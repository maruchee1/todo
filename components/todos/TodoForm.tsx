"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/client";
import { WEEK_DAYS, toDateString, weekRangeLabel } from "@/lib/utils";
import {
  PRIORITIES,
  PRIORITY_LABELS,
  type Goal,
  type Priority,
  type Todo,
  type TodoInput,
  type WeeklyPlan,
} from "@/types";

interface Props {
  /** 수정할 할 일. 없으면 새 할 일이다. */
  todo?: Todo;
  /** 새 할 일의 기본값. */
  defaults?: Partial<TodoInput>;
  plans: WeeklyPlan[];
  goals: Goal[];
  /** 오늘 날짜(YYYY-MM-DD). 지난 마감일 경고에 쓴다. */
  today: string | null;
  onSubmit: (input: TodoInput) => Promise<unknown>;
  onCancel: () => void;
}

export function TodoForm({ todo, defaults, plans, goals, today, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState({
    title: todo?.title ?? defaults?.title ?? "",
    description: todo?.description ?? defaults?.description ?? "",
    priority: todo?.priority ?? defaults?.priority ?? ("medium" as Priority),
    dueDate: todo?.dueDate ? toDateString(todo.dueDate) : (defaults?.dueDate ?? ""),
    weeklyPlanId: todo ? (todo.weeklyPlanId ?? "") : (defaults?.weeklyPlanId ?? ""),
    goalId: todo ? (todo.goalId ?? "") : (defaults?.goalId ?? ""),
    dayOfWeek: (todo ? todo.dayOfWeek : (defaults?.dayOfWeek ?? null)) as number | null,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const pastDue = Boolean(today && form.dueDate && form.dueDate < today);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSubmit({
        title: form.title,
        description: form.description,
        priority: form.priority,
        dueDate: form.dueDate || null,
        weeklyPlanId: form.weeklyPlanId || null,
        goalId: form.goalId || null,
        // 요일 배치는 주간 계획에 속한 할 일에만 의미가 있다.
        dayOfWeek: form.weeklyPlanId ? form.dayOfWeek : null,
      });
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="todo-title">
          제목
        </label>
        <input
          id="todo-title"
          className="input"
          autoFocus
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </div>

      <div>
        <label className="label" htmlFor="todo-description">
          설명
        </label>
        <textarea
          id="todo-description"
          className="input"
          rows={2}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="todo-priority">
            우선순위
          </label>
          <select
            id="todo-priority"
            className="input"
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
          >
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="todo-due">
            마감일
          </label>
          <input
            id="todo-due"
            type="date"
            className="input"
            value={form.dueDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
          />
        </div>
      </div>
      {pastDue && (
        <p data-testid="past-due-warning" className="text-xs text-amber-700">
          마감일이 오늘보다 이전입니다.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="todo-plan">
            주간 계획
          </label>
          <select
            id="todo-plan"
            className="input"
            value={form.weeklyPlanId}
            onChange={(e) => setForm({ ...form, weeklyPlanId: e.target.value })}
          >
            <option value="">연결 안 함</option>
            {plans.map((plan) => (
              <option key={plan._id} value={plan._id}>
                {weekRangeLabel(toDateString(plan.weekStart))}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="todo-day">
            요일
          </label>
          <select
            id="todo-day"
            className="input"
            disabled={!form.weeklyPlanId}
            value={form.dayOfWeek ?? ""}
            onChange={(e) =>
              setForm({ ...form, dayOfWeek: e.target.value === "" ? null : Number(e.target.value) })
            }
          >
            <option value="">미배치</option>
            {WEEK_DAYS.map(({ day, label }) => (
              <option key={day} value={day}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="todo-goal">
          1년 목표
        </label>
        <select
          id="todo-goal"
          className="input"
          value={form.goalId}
          onChange={(e) => setForm({ ...form, goalId: e.target.value })}
        >
          <option value="">연결 안 함</option>
          {goals.map((goal) => (
            <option key={goal._id} value={goal._id}>
              {goal.title}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          저장
        </button>
      </div>
    </form>
  );
}
