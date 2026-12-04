"use client";

import { useCallback } from "react";
import { LoadGate } from "@/components/shared/LoadGate";
import { KanbanBoardLazy } from "@/components/todos/KanbanBoardLazy";
import { useLoad } from "@/lib/hooks";
import { useStore } from "@/store";

export default function TodosPage() {
  const fetchTodos = useStore((state) => state.fetchTodos);
  const fetchGoals = useStore((state) => state.fetchGoals);
  const fetchPlans = useStore((state) => state.fetchPlans);

  // 주간 계획과 목표는 할 일 폼의 연결 선택지에 쓴다.
  const load = useCallback(
    () => Promise.all([fetchTodos(), fetchGoals(), fetchPlans()]),
    [fetchTodos, fetchGoals, fetchPlans],
  );

  return (
    <LoadGate state={useLoad(load)}>
      <KanbanBoardLazy />
    </LoadGate>
  );
}
