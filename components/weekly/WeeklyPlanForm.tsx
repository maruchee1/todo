"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/client";
import { toDateString, weekRangeLabel, weekStartOf } from "@/lib/utils";
import {
  MAX_WEEKLY_GOALS,
  type Goal,
  type WeeklyGoalInput,
  type WeeklyPlan,
  type WeeklyPlanInput,
} from "@/types";

interface Props {
  /** 수정할 주간 계획. 없으면 새로 만든다. */
  plan?: WeeklyPlan;
  /** 새 계획의 기본 날짜 (YYYY-MM-DD). */
  defaultDate?: string;
  goals: Goal[];
  onSubmit: (input: WeeklyPlanInput) => Promise<unknown>;
  onCancel: () => void;
}

export function WeeklyPlanForm({ plan, defaultDate = "", goals, onSubmit, onCancel }: Props) {
  const [date, setDate] = useState(plan ? toDateString(plan.weekStart) : defaultDate);
  const [weeklyGoals, setWeeklyGoals] = useState<WeeklyGoalInput[]>(
    plan ? plan.goals.map(({ text, done }) => ({ text, done })) : [{ text: "" }],
  );
  const [memo, setMemo] = useState(plan?.memo ?? "");
  const [goalId, setGoalId] = useState(plan?.goalId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setGoalText = (index: number, text: string) =>
    setWeeklyGoals(weeklyGoals.map((goal, i) => (i === index ? { ...goal, text } : goal)));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!date) return setError("주를 선택하세요");
    setError(null);
    setSaving(true);
    try {
      await onSubmit({
        weekStart: date,
        // 비워 둔 칸은 보내지 않는다.
        goals: weeklyGoals.filter((goal) => goal.text.trim() !== ""),
        memo,
        goalId: goalId || null,
      });
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="plan-date">
          주 (그 주에 속한 아무 날짜)
        </label>
        <input
          id="plan-date"
          type="date"
          className="input"
          disabled={Boolean(plan)}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {date && (
          <p className="mt-1 text-xs text-slate-500">{weekRangeLabel(weekStartOf(date))}</p>
        )}
      </div>

      <fieldset>
        <legend className="label">
          주간 목표 ({weeklyGoals.length}/{MAX_WEEKLY_GOALS})
        </legend>
        <div className="space-y-2">
          {weeklyGoals.map((goal, index) => (
            <div key={index} className="flex gap-2">
              <input
                className="input"
                aria-label={`주간 목표 ${index + 1}`}
                value={goal.text}
                onChange={(e) => setGoalText(index, e.target.value)}
              />
              <button
                type="button"
                className="btn shrink-0"
                aria-label={`주간 목표 ${index + 1} 빼기`}
                onClick={() => setWeeklyGoals(weeklyGoals.filter((_, i) => i !== index))}
              >
                빼기
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn mt-2"
          disabled={weeklyGoals.length >= MAX_WEEKLY_GOALS}
          onClick={() => setWeeklyGoals([...weeklyGoals, { text: "" }])}
        >
          목표 칸 추가
        </button>
      </fieldset>

      <div>
        <label className="label" htmlFor="plan-memo">
          메모
        </label>
        <textarea
          id="plan-memo"
          className="input"
          rows={2}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />
      </div>

      <div>
        <label className="label" htmlFor="plan-goal">
          연결할 1년 목표
        </label>
        <select
          id="plan-goal"
          className="input"
          value={goalId}
          onChange={(e) => setGoalId(e.target.value)}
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
