"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/shared/Badge";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { isOverdue, toDateString } from "@/lib/utils";
import type { Todo } from "@/types";

export interface TodoCardInfo {
  todo: Todo;
  /** 연결된 1년 목표 제목 */
  goalTitle?: string;
  /** 오늘 날짜. 지난 마감일을 빨갛게 표시하는 데 쓴다 */
  today: string | null;
}

/** 카드의 내용. 드래그 중 떠다니는 복사본(DragOverlay)도 이것으로 그린다. */
export function TodoCardBody({
  todo,
  goalTitle,
  today,
  actions,
}: TodoCardInfo & { actions?: React.ReactNode }) {
  const overdue = today !== null && isOverdue(todo, today);
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <p
          className={`min-w-0 text-sm break-words ${
            todo.status === "done" ? "text-slate-500 line-through" : ""
          }`}
        >
          {todo.title}
        </p>
        {actions}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <PriorityBadge priority={todo.priority} />
        {todo.dueDate && (
          <span
            data-testid="due-date"
            data-overdue={overdue}
            className={overdue ? "font-medium text-red-600" : "text-slate-600"}
          >
            마감 {toDateString(todo.dueDate)}
          </span>
        )}
        {goalTitle && <Badge className="bg-indigo-50 text-indigo-700">{goalTitle}</Badge>}
      </div>
    </>
  );
}

const CARD_CLASS = "rounded-md border border-slate-200 bg-white p-3 shadow-sm";

export function TodoCardOverlay(props: TodoCardInfo) {
  return (
    <div className={`${CARD_CLASS} cursor-grabbing shadow-lg ring-2 ring-indigo-300`}>
      <TodoCardBody {...props} />
    </div>
  );
}

export function TodoCard({
  onEdit,
  onDelete,
  ...info
}: TodoCardInfo & { onEdit: () => void; onDelete: () => void }) {
  const { todo } = info;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: todo._id,
    data: { status: todo.status },
  });
  return (
    <article
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-label={todo.title}
      data-testid="todo-card"
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`${CARD_CLASS} cursor-grab touch-none outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <TodoCardBody
        {...info}
        actions={
          <div className="flex shrink-0 gap-0.5">
            <button type="button" className="btn-text" onClick={onEdit}>
              수정
            </button>
            <button type="button" className="btn-text" onClick={onDelete}>
              삭제
            </button>
          </div>
        }
      />
    </article>
  );
}
