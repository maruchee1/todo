"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/client";
import { percent } from "@/lib/utils";
import { useStore } from "@/store";
import type { Todo, WeeklyPlan } from "@/types";
import { ProgressBar } from "./ProgressBar";
import { WeeklyGoalItem } from "./WeeklyGoalItem";

/** 주간 목표 체크리스트와 주간 진행률. 대시보드와 주간 계획 상세가 함께 쓴다. */
export function WeeklyGoals({ plan, todos }: { plan: WeeklyPlan; todos: Todo[] }) {
  const toggleGoal = useStore((state) => state.toggleGoal);
  const [error, setError] = useState<string | null>(null);

  const doneGoals = plan.goals.filter((g) => g.done).length;
  const doneTodos = todos.filter((t) => t.status === "done").length;

  function toggle(index: number, done: boolean) {
    setError(null);
    toggleGoal(plan._id, index, done).catch((caught) => setError(errorMessage(caught)));
  }

  return (
    <section aria-label="주간 목표" className="card space-y-3">
      <h2 className="font-semibold">
        주간 목표{" "}
        <span className="text-sm font-normal text-slate-500">
          {doneGoals}/{plan.goals.length} 달성
        </span>
      </h2>
      {plan.goals.length === 0 ? (
        <p className="text-sm text-slate-500">아직 주간 목표가 없습니다.</p>
      ) : (
        <ul>
          {plan.goals.map((goal, index) => (
            <WeeklyGoalItem
              key={goal._id}
              goal={goal}
              onToggle={(done) => toggle(index, done)}
            />
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <ProgressBar label="주간 목표 달성률" value={percent(doneGoals, plan.goals.length)} />
        <ProgressBar label="할 일 진행률" value={percent(doneTodos, todos.length)} />
      </div>
    </section>
  );
}
