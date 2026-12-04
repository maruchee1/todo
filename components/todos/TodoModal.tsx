"use client";

import { useEffect } from "react";
import { Modal } from "@/components/shared/Modal";
import { useToday } from "@/lib/hooks";
import { useStore } from "@/store";
import type { Todo, TodoInput } from "@/types";
import { TodoForm } from "./TodoForm";

interface Props {
  /** 수정할 할 일. 없으면 새로 만든다. */
  todo?: Todo;
  defaults?: Partial<TodoInput>;
  onClose: () => void;
}

export function TodoModal({ todo, defaults, onClose }: Props) {
  const plans = useStore((state) => state.plans);
  const goals = useStore((state) => state.goals);
  const addTodo = useStore((state) => state.addTodo);
  const updateTodo = useStore((state) => state.updateTodo);
  const fetchGoals = useStore((state) => state.fetchGoals);
  const fetchPlans = useStore((state) => state.fetchPlans);
  const today = useToday();

  // 화면에 따라 일부 주의 계획만 불러와 있을 수 있으므로, 연결 선택지를 위해 전체를 받는다.
  useEffect(() => {
    void fetchPlans().catch(() => {});
  }, [fetchPlans]);

  async function save(input: TodoInput) {
    await (todo ? updateTodo(todo._id, input) : addTodo(input));
    // 연결이 바뀌면 목표 진행률도 바뀐다.
    void fetchGoals().catch(() => {});
    onClose();
  }

  return (
    <Modal title={todo ? "할 일 수정" : "할 일 추가"} onClose={onClose}>
      <TodoForm
        todo={todo}
        defaults={defaults}
        plans={plans}
        goals={goals}
        today={today?.today ?? null}
        onSubmit={save}
        onCancel={onClose}
      />
    </Modal>
  );
}
