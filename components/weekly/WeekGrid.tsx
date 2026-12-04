"use client";

import { useState } from "react";
import { Modal } from "@/components/shared/Modal";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { errorMessage } from "@/lib/client";
import { WEEK_DAYS, getWeekDays, toDateString } from "@/lib/utils";
import { useStore } from "@/store";
import { STATUS_LABELS, type Todo, type WeeklyPlan } from "@/types";

/** 요일별 7열 그리드. 요일 셀을 클릭해 그 요일에 할 일을 배치한다. */
export function WeekGrid({ plan }: { plan: WeeklyPlan }) {
  const todos = useStore((state) => state.todos);
  const placeTodo = useStore((state) => state.placeTodo);
  const addTodo = useStore((state) => state.addTodo);
  const [pickingDay, setPickingDay] = useState<number | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const dates = getWeekDays(toDateString(plan.weekStart));
  const planTodos = todos.filter((t) => t.weeklyPlanId === plan._id);
  const picking = WEEK_DAYS.find(({ day }) => day === pickingDay);
  // 이 계획에 속하지만 그 요일에 없는 할 일, 그리고 아직 어느 계획에도 속하지 않은 할 일
  const candidates = todos.filter(
    (t) =>
      (t.weeklyPlanId === plan._id && t.dayOfWeek !== pickingDay) || t.weeklyPlanId === null,
  );

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    }
  }

  function closePicker() {
    setPickingDay(null);
    setNewTitle("");
    setError(null);
  }

  async function place(todo: Todo, day: number) {
    if (await run(() => placeTodo(todo._id, { dayOfWeek: day, weeklyPlanId: plan._id }))) {
      closePicker();
    }
  }

  async function createOn(day: number, event: React.FormEvent) {
    event.preventDefault();
    const created = await run(() =>
      addTodo({ title: newTitle, weeklyPlanId: plan._id, dayOfWeek: day }),
    );
    if (created) closePicker();
  }

  return (
    <section aria-label="요일별 할 일" className="space-y-2">
      <h2 className="font-semibold">요일별 할 일</h2>
      <p className="text-xs text-slate-500">요일 칸을 눌러 그 요일에 할 일을 배치하세요.</p>
      {error && pickingDay === null && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {WEEK_DAYS.map(({ day, label }, column) => (
          <div
            key={day}
            data-testid={`day-${day}`}
            className="flex min-h-36 flex-col rounded-lg border border-slate-200 bg-slate-100 p-2"
          >
            <h3 className="mb-2 text-xs font-semibold text-slate-700">
              {label} {dates[column].slice(5).replace("-", "/")}
            </h3>
            <ul className="flex-1 space-y-1.5">
              {planTodos
                .filter((t) => t.dayOfWeek === day)
                .map((todo) => (
                  <li
                    key={todo._id}
                    data-testid="day-todo"
                    className="rounded-md border border-slate-200 bg-white p-2 text-sm shadow-sm"
                  >
                    <p
                      className={`break-words ${
                        todo.status === "done" ? "text-slate-500 line-through" : ""
                      }`}
                    >
                      {todo.title}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-1 text-xs text-slate-500">
                      <span>{STATUS_LABELS[todo.status]}</span>
                      <button
                        type="button"
                        className="btn-text"
                        aria-label={`${todo.title} 요일 배치 해제`}
                        onClick={() => void run(() => placeTodo(todo._id, { dayOfWeek: null }))}
                      >
                        빼기
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
            <button
              type="button"
              className="btn-text mt-2 w-full border border-dashed border-slate-300 py-1.5"
              aria-label={`${label}요일에 할 일 배치`}
              onClick={() => setPickingDay(day)}
            >
              + 배치
            </button>
          </div>
        ))}
      </div>

      {picking && (
        <Modal title={`${picking.label}요일에 할 일 배치`} onClose={closePicker}>
          <div className="space-y-3">
            <form onSubmit={(event) => void createOn(picking.day, event)} className="flex gap-2">
              <input
                className="input"
                aria-label="새 할 일 제목"
                placeholder="새 할 일"
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <button type="submit" className="btn-primary shrink-0">
                만들어 배치
              </button>
            </form>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {candidates.length > 0 && (
              <>
                <p className="label">기존 할 일에서 고르기</p>
                <ul className="max-h-64 space-y-1.5 overflow-y-auto">
                  {candidates.map((todo) => (
                    <li key={todo._id}>
                      <button
                        type="button"
                        data-testid="day-candidate"
                        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-sm hover:border-indigo-300"
                        onClick={() => void place(todo, picking.day)}
                      >
                        <span className="min-w-0 break-words">{todo.title}</span>
                        <PriorityBadge priority={todo.priority} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
