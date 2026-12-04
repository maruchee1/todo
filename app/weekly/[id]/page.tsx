"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useState } from "react";
import { Badge } from "@/components/shared/Badge";
import { LoadGate } from "@/components/shared/LoadGate";
import { Modal } from "@/components/shared/Modal";
import { NoteField } from "@/components/weekly/NoteField";
import { WeekGrid } from "@/components/weekly/WeekGrid";
import { WeeklyGoals } from "@/components/weekly/WeeklyGoals";
import { WeeklyPlanForm } from "@/components/weekly/WeeklyPlanForm";
import { errorMessage } from "@/lib/client";
import { useLoad } from "@/lib/hooks";
import { toDateString, weekRangeLabel } from "@/lib/utils";
import { useStore } from "@/store";

export default function WeeklyPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const plan = useStore((state) => state.plans.find((p) => p._id === id));
  const todos = useStore((state) => state.todos);
  const goals = useStore((state) => state.goals);
  const fetchPlan = useStore((state) => state.fetchPlan);
  const fetchTodos = useStore((state) => state.fetchTodos);
  const fetchGoals = useStore((state) => state.fetchGoals);
  const updatePlan = useStore((state) => state.updatePlan);
  const deletePlan = useStore((state) => state.deletePlan);

  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(
    () => Promise.all([fetchPlan(id), fetchTodos(), fetchGoals()]),
    [id, fetchPlan, fetchTodos, fetchGoals],
  );
  const state = useLoad(load);

  async function remove() {
    setDeleteError(null);
    try {
      await deletePlan(id);
      router.push("/weekly");
    } catch (caught) {
      setDeleteError(errorMessage(caught));
    }
  }

  const linkedGoal = goals.find((g) => g._id === plan?.goalId);

  return (
    <LoadGate state={state}>
      {plan && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/weekly" className="text-sm text-indigo-700 underline">
                ← 목록
              </Link>
              <h2 className="font-semibold">{weekRangeLabel(toDateString(plan.weekStart))}</h2>
              {linkedGoal && (
                <Badge className="bg-indigo-50 text-indigo-700">1년 목표: {linkedGoal.title}</Badge>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn" onClick={() => setDialog("edit")}>
                계획 수정
              </button>
              <button type="button" className="btn" onClick={() => setDialog("delete")}>
                계획 삭제
              </button>
            </div>
          </div>

          <WeeklyGoals plan={plan} todos={todos.filter((t) => t.weeklyPlanId === plan._id)} />
          <WeekGrid plan={plan} />

          <div className="grid gap-4 md:grid-cols-2">
            {/* key: 계획 수정 창에서 메모를 바꾸면 입력란을 새 값으로 다시 시작한다. */}
            <NoteField
              key={`memo-${plan.memo}`}
              label="주간 메모"
              placeholder="이번 주에 기억할 것"
              initialValue={plan.memo}
              save={(memo) => updatePlan(id, { memo })}
            />
            <NoteField
              key={`retrospective-${plan.retrospective}`}
              label="주간 회고"
              placeholder="잘한 것, 아쉬운 것, 다음 주에 바꿀 것"
              initialValue={plan.retrospective}
              save={(retrospective) => updatePlan(id, { retrospective })}
            />
          </div>

          {dialog === "edit" && (
            <Modal title="주간 계획 수정" onClose={() => setDialog(null)}>
              <WeeklyPlanForm
                plan={plan}
                goals={goals}
                onSubmit={async ({ goals, memo, goalId }) => {
                  await updatePlan(id, { goals, memo, goalId });
                  void fetchGoals().catch(() => {});
                  setDialog(null);
                }}
                onCancel={() => setDialog(null)}
              />
            </Modal>
          )}

          {dialog === "delete" && (
            <Modal title="주간 계획 삭제" onClose={() => setDialog(null)}>
              <p className="text-sm text-slate-700">
                이 주간 계획을 삭제할까요? 연결된 할 일은 남고, 연결과 요일 배치만 해제됩니다.
              </p>
              {deleteError && (
                <p role="alert" className="error mt-3">
                  {deleteError}
                </p>
              )}
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" className="btn" onClick={() => setDialog(null)}>
                  취소
                </button>
                <button type="button" className="btn-primary" onClick={() => void remove()}>
                  삭제
                </button>
              </div>
            </Modal>
          )}
        </div>
      )}
    </LoadGate>
  );
}
