"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { LoadGate } from "@/components/shared/LoadGate";
import { Modal } from "@/components/shared/Modal";
import { KanbanBoardLazy } from "@/components/todos/KanbanBoardLazy";
import { WeeklyGoals } from "@/components/weekly/WeeklyGoals";
import { WeeklyPlanForm } from "@/components/weekly/WeeklyPlanForm";
import { useLoad, useToday } from "@/lib/hooks";
import { toDateString, weekRangeLabel } from "@/lib/utils";
import { useStore } from "@/store";
import { STATUS_LABELS, TODO_STATUSES } from "@/types";

export default function DashboardPage() {
  const now = useToday();
  const weekStart = now?.weekStart ?? null;

  const todos = useStore((state) => state.todos);
  const goals = useStore((state) => state.goals);
  const plans = useStore((state) => state.plans);
  const fetchTodos = useStore((state) => state.fetchTodos);
  const fetchGoals = useStore((state) => state.fetchGoals);
  const fetchPlans = useStore((state) => state.fetchPlans);
  const addPlan = useStore((state) => state.addPlan);
  const [creating, setCreating] = useState(false);

  // 이번 주의 주간 계획을 자동으로 조회한다.
  const load = useCallback(
    () => Promise.all([fetchPlans({ weekStart: weekStart! }), fetchTodos(), fetchGoals()]),
    [weekStart, fetchPlans, fetchTodos, fetchGoals],
  );
  const state = useLoad(weekStart ? load : null);

  const plan = plans.find((p) => toDateString(p.weekStart) === weekStart);
  const weekTodos = plan ? todos.filter((t) => t.weeklyPlanId === plan._id) : [];
  // 할 일은 직접 연결된 목표에, 없으면 주간 계획이 연결된 목표에 속한다.
  const linkedCount = (goalId: string) =>
    weekTodos.filter((t) => (t.goalId ?? plan?.goalId) === goalId).length;

  return (
    <LoadGate state={state}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          이번 주 <span className="font-medium">{weekStart && weekRangeLabel(weekStart)}</span>
        </p>

        {!plan ? (
          <section aria-label="이번 주 계획" className="card border-indigo-200 bg-indigo-50">
            <p className="font-medium">이번 주 계획이 아직 없습니다</p>
            <p className="mt-1 text-sm text-slate-600">
              {goals.length === 0
                ? "1년 목표를 먼저 정하면 주간 계획과 할 일을 그 목표에 연결할 수 있습니다."
                : "1년 목표를 바탕으로 이번 주에 집중할 목표를 정해 보세요."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
                이번 주 계획 만들기
              </button>
              {goals.length === 0 && (
                <Link href="/goals" className="btn">
                  1년 목표 작성하기
                </Link>
              )}
            </div>
          </section>
        ) : (
          <>
            <WeeklyGoals plan={plan} todos={weekTodos} />

            <div className="grid gap-4 md:grid-cols-2">
              <section aria-label="상태별 할 일" className="card">
                <h2 className="mb-3 font-semibold">상태별 할 일</h2>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {TODO_STATUSES.map((status) => (
                    <div key={status} className="rounded-md bg-slate-50 py-3">
                      <dd data-testid={`summary-${status}`} className="text-2xl font-semibold">
                        {weekTodos.filter((t) => t.status === status).length}
                      </dd>
                      <dt className="text-xs text-slate-600">{STATUS_LABELS[status]}</dt>
                    </div>
                  ))}
                </dl>
              </section>

              <section aria-label="1년 목표별 이번 주 할 일" className="card">
                <h2 className="mb-3 font-semibold">1년 목표별 이번 주 할 일</h2>
                {goals.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    아직 1년 목표가 없습니다.{" "}
                    <Link href="/goals" className="text-indigo-700 underline">
                      목표 작성하기
                    </Link>
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-sm">
                    {goals.map((goal) => (
                      <li
                        key={goal._id}
                        data-testid="goal-count"
                        className="flex justify-between gap-2"
                      >
                        <span className="min-w-0 truncate">{goal.title}</span>
                        <span className="shrink-0 font-medium tabular-nums">
                          {linkedCount(goal._id)}개
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="flex items-center justify-between">
              <h2 className="font-semibold">이번 주 할 일</h2>
              <Link href={`/weekly/${plan._id}`} className="text-sm text-indigo-700 underline">
                주간 계획 열기
              </Link>
            </div>
            <KanbanBoardLazy weeklyPlanId={plan._id} />
          </>
        )}

        {creating && weekStart && (
          <Modal title="이번 주 계획 만들기" onClose={() => setCreating(false)}>
            <WeeklyPlanForm
              defaultDate={weekStart}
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
