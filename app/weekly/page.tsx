"use client";

import { useCallback, useState } from "react";
import { LoadGate } from "@/components/shared/LoadGate";
import { Modal } from "@/components/shared/Modal";
import { WeeklyPlanCard } from "@/components/weekly/WeeklyPlanCard";
import { WeeklyPlanForm } from "@/components/weekly/WeeklyPlanForm";
import { useLoad, useToday } from "@/lib/hooks";
import { addWeeks, toDateString } from "@/lib/utils";
import { useStore } from "@/store";

/** 이번 주를 포함해 최근 몇 주의 계획을 보여줄지. */
const RECENT_WEEKS = 4;

export default function WeeklyListPage() {
  const now = useToday();
  const from = now ? addWeeks(now.weekStart, -(RECENT_WEEKS - 1)) : null;

  const plans = useStore((state) => state.plans);
  const goals = useStore((state) => state.goals);
  const fetchPlans = useStore((state) => state.fetchPlans);
  const fetchGoals = useStore((state) => state.fetchGoals);
  const addPlan = useStore((state) => state.addPlan);
  const [creating, setCreating] = useState(false);

  const load = useCallback(
    () => Promise.all([fetchPlans({ from: from! }), fetchGoals()]),
    [from, fetchPlans, fetchGoals],
  );
  const state = useLoad(from ? load : null);

  const recent = plans.filter((p) => from !== null && toDateString(p.weekStart) >= from);

  return (
    <LoadGate state={state}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">최근 {RECENT_WEEKS}주</h2>
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            주간 계획 만들기
          </button>
        </div>

        {recent.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            최근 {RECENT_WEEKS}주 동안의 주간 계획이 없습니다.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {recent.map((plan) => (
              <WeeklyPlanCard
                key={plan._id}
                plan={plan}
                goalTitle={goals.find((g) => g._id === plan.goalId)?.title}
                isCurrent={toDateString(plan.weekStart) === now?.weekStart}
              />
            ))}
          </div>
        )}

        {creating && (
          <Modal title="주간 계획 만들기" onClose={() => setCreating(false)}>
            <WeeklyPlanForm
              defaultDate={now?.today}
              goals={goals}
              onSubmit={async (input) => {
                await addPlan(input);
                setCreating(false);
              }}
              onCancel={() => setCreating(false)}
            />
          </Modal>
        )}
      </div>
    </LoadGate>
  );
}
