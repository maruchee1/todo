"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useState } from "react";
import { errorMessage } from "@/lib/client";
import { orderForDrop } from "@/lib/fractionalIndex";
import { useToday } from "@/lib/hooks";
import { columnTodos } from "@/lib/utils";
import { useStore } from "@/store";
import { TODO_STATUSES, type Todo, type TodoStatus } from "@/types";
import { KanbanColumn } from "./KanbanColumn";
import { TodoCard, TodoCardOverlay } from "./TodoCard";
import { TodoModal } from "./TodoModal";

const isStatus = (id: unknown): id is TodoStatus => TODO_STATUSES.includes(id as TodoStatus);

/** 좌우 화살표는 옆 컬럼으로, 위아래 화살표는 컬럼 안에서 이동한다. */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") {
    return sortableKeyboardCoordinates(event, args);
  }
  const { collisionRect, droppableRects } = args.context;
  if (!collisionRect) return undefined;
  const center = collisionRect.left + collisionRect.width / 2;
  const current = TODO_STATUSES.findIndex((status) => {
    const rect = droppableRects.get(status);
    return rect && center >= rect.left && center <= rect.right;
  });
  const next = TODO_STATUSES[current + (event.code === "ArrowRight" ? 1 : -1)];
  const rect = current >= 0 && next ? droppableRects.get(next) : undefined;
  if (!rect) return undefined;
  event.preventDefault();
  return { x: rect.left + (rect.width - collisionRect.width) / 2, y: args.currentCoordinates.y };
};

/**
 * 드래그 중인 카드가 어느 컬럼 위에 있는지 먼저 정하고, 그 컬럼 안에서 가장 가까운 카드를 고른다.
 * 컬럼이 가로로 나란할 때도(넓은 화면) 세로로 쌓일 때도(좁은 화면) 동작하도록 점이 컬럼 안에 있는지 본다.
 */
const collisionDetection: CollisionDetection = (args) => {
  const point = args.pointerCoordinates ?? {
    x: args.collisionRect.left + args.collisionRect.width / 2,
    y: args.collisionRect.top + args.collisionRect.height / 2,
  };
  const columns = args.droppableContainers.filter((container) => isStatus(container.id));
  const contains = (id: (typeof columns)[number]["id"], checkY: boolean) => {
    const rect = args.droppableRects.get(id);
    if (!rect || point.x < rect.left || point.x > rect.right) return false;
    return !checkY || (point.y >= rect.top && point.y <= rect.bottom);
  };
  // 정확히 컬럼 안이면 그 컬럼, 아니면 세로 위치는 무시하고 가로로 겹치는 컬럼.
  const column =
    columns.find((c) => contains(c.id, true)) ?? columns.find((c) => contains(c.id, false));
  if (!column) return [];

  const cards = args.droppableContainers.filter(
    (container) => container.data.current?.status === column.id,
  );
  const lowestCardBottom = Math.max(
    ...cards.map((card) => args.droppableRects.get(card.id)?.bottom ?? -Infinity),
  );
  // 빈 컬럼이거나 마지막 카드보다 아래에 놓으면 컬럼의 맨 끝으로 간다.
  if (point.y > lowestCardBottom) return [{ id: column.id }];
  return closestCenter({ ...args, droppableContainers: cards });
};

interface Props {
  /** 지정하면 이 주간 계획에 속한 할 일만 보여주고, 새 할 일도 이 계획에 연결한다. */
  weeklyPlanId?: string;
}

export function KanbanBoard({ weeklyPlanId }: Props) {
  const allTodos = useStore((state) => state.todos);
  const goals = useStore((state) => state.goals);
  const reorderTodo = useStore((state) => state.reorderTodo);
  const deleteTodo = useStore((state) => state.deleteTodo);
  const fetchGoals = useStore((state) => state.fetchGoals);
  const today = useToday()?.today ?? null;

  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<{ todo?: Todo } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  );

  const todos = weeklyPlanId ? allTodos.filter((t) => t.weeklyPlanId === weeklyPlanId) : allTodos;
  const goalTitle = (todo: Todo) => goals.find((g) => g._id === todo.goalId)?.title;
  const active = todos.find((t) => t._id === activeId);

  /** 저장 후 목표 진행률을 다시 받는다. 실패는 화면에 표시한다. */
  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      void fetchGoals().catch(() => {});
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const moving = todos.find((t) => t._id === active.id);
    if (!moving) return;

    // 순서 키는 전체 할 일 기준이므로, 화면에 보이지 않는 카드도 이웃으로 계산한다.
    const overTodo = isStatus(over.id) ? undefined : allTodos.find((t) => t._id === over.id);
    const status = isStatus(over.id) ? over.id : overTodo?.status;
    if (!status) return;
    const column = columnTodos(allTodos, status);
    const others = column.filter((t) => t._id !== moving._id);
    const index = overTodo ? column.findIndex((t) => t._id === overTodo._id) : others.length;
    if (status === moving.status && index === column.findIndex((t) => t._id === moving._id)) return;

    void run(() => reorderTodo(moving._id, status, orderForDrop(others, index, moving)));
  }

  return (
    <section aria-label="칸반 보드" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          카드를 끌어서 옮기세요. 키보드로는 스페이스로 집고 화살표로 옮깁니다.
        </p>
        <button type="button" className="btn-primary shrink-0" onClick={() => setModal({})}>
          할 일 추가
        </button>
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={({ active }) => setActiveId(String(active.id))}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={handleDragEnd}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "스페이스 키로 카드를 집고, 화살표 키로 옮긴 뒤, 스페이스 키로 놓습니다. Esc 키로 취소합니다.",
          },
        }}
      >
        <div className="grid gap-3 md:grid-cols-3">
          {TODO_STATUSES.map((status) => (
            <KanbanColumn key={status} status={status} todos={columnTodos(todos, status)}>
              {(todo) => (
                <TodoCard
                  key={todo._id}
                  todo={todo}
                  goalTitle={goalTitle(todo)}
                  today={today}
                  onEdit={() => setModal({ todo })}
                  onDelete={() => void run(() => deleteTodo(todo._id))}
                />
              )}
            </KanbanColumn>
          ))}
        </div>
        <DragOverlay>
          {active && <TodoCardOverlay todo={active} goalTitle={goalTitle(active)} today={today} />}
        </DragOverlay>
      </DndContext>

      {modal && (
        <TodoModal
          todo={modal.todo}
          defaults={weeklyPlanId ? { weeklyPlanId } : undefined}
          onClose={() => setModal(null)}
        />
      )}
    </section>
  );
}
