"use client";

import { useCallback, useState } from "react";
import { GoalCard } from "@/components/goals/GoalCard";
import { GoalForm } from "@/components/goals/GoalForm";
import { LoadGate } from "@/components/shared/LoadGate";
import { Modal } from "@/components/shared/Modal";
import { errorMessage } from "@/lib/client";
import { useLoad } from "@/lib/hooks";
import { useStore } from "@/store";
import type { Goal } from "@/types";

type Dialog = { kind: "create" } | { kind: "edit" | "delete"; goal: Goal };

export default function GoalsPage() {
  const goals = useStore((state) => state.goals);
  const fetchGoals = useStore((state) => state.fetchGoals);
  const addGoal = useStore((state) => state.addGoal);
  const updateGoal = useStore((state) => state.updateGoal);
  const deleteGoal = useStore((state) => state.deleteGoal);

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const state = useLoad(useCallback(() => fetchGoals(), [fetchGoals]));

  const close = () => {
    setDialog(null);
    setDeleteError(null);
  };

  async function remove(goal: Goal) {
    setDeleteError(null);
    try {
      await deleteGoal(goal._id);
      close();
    } catch (caught) {
      setDeleteError(errorMessage(caught));
    }
  }

  return (
    <LoadGate state={state}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-slate-600">올해 이루고 싶은 목표를 적고 진행 상황을 봅니다.</p>
          <button
            type="button"
            className="btn-primary shrink-0"
            onClick={() => setDialog({ kind: "create" })}
          >
            목표 추가
          </button>
        </div>

        {goals.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">아직 1년 목표가 없습니다.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {goals.map((goal) => (
              <GoalCard
                key={goal._id}
                goal={goal}
                onEdit={() => setDialog({ kind: "edit", goal })}
                onDelete={() => setDialog({ kind: "delete", goal })}
              />
            ))}
          </ul>
        )}

        {dialog?.kind === "create" && (
          <Modal title="목표 추가" onClose={close}>
            <GoalForm
              onSubmit={async (input) => {
                await addGoal(input);
                close();
              }}
              onCancel={close}
            />
          </Modal>
        )}

        {dialog?.kind === "edit" && (
          <Modal title="목표 수정" onClose={close}>
            <GoalForm
              goal={dialog.goal}
              onSubmit={async (input) => {
                await updateGoal(dialog.goal._id, input);
                close();
              }}
              onCancel={close}
            />
          </Modal>
        )}

        {dialog?.kind === "delete" && (
          <Modal title="목표 삭제" onClose={close}>
            <p className="text-sm text-slate-700">
              ‘{dialog.goal.title}’ 목표를 삭제할까요? 연결된 할 일과 주간 계획은 남고, 연결만
              해제됩니다.
            </p>
            {deleteError && (
              <p role="alert" className="error mt-3">
                {deleteError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn" onClick={close}>
                취소
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void remove(dialog.goal)}
              >
                삭제
              </button>
            </div>
          </Modal>
        )}
      </div>
    </LoadGate>
  );
}
