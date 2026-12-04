"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { STATUS_LABELS, type Todo, type TodoStatus } from "@/types";

export function KanbanColumn({
  status,
  todos,
  children,
}: {
  status: TodoStatus;
  /** 화면에 보이는 순서대로 정렬된 이 컬럼의 할 일 */
  todos: Todo[];
  children: (todo: Todo) => React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div
      ref={setNodeRef}
      data-testid={`column-${status}`}
      data-over={isOver}
      className={`min-h-40 rounded-md border p-3 md:min-h-64 ${
        isOver ? "border-ink bg-surface-strong" : "border-transparent bg-surface-soft"
      }`}
    >
      <h3 className="mb-3 flex items-center justify-between text-base font-semibold">
        {STATUS_LABELS[status]}
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs text-muted">
          {todos.length}
        </span>
      </h3>
      <SortableContext items={todos.map((t) => t._id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2">{todos.map(children)}</div>
      </SortableContext>
    </div>
  );
}
