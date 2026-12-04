import type { Goal } from "@/types";
import { GoalProgress } from "./GoalProgress";

export function GoalCard({
  goal,
  onEdit,
  onDelete,
}: {
  goal: Goal;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <li data-testid="goal-card" className="card space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold break-words">{goal.title}</h3>
          {goal.description && (
            <p className="mt-1 text-sm break-words whitespace-pre-wrap text-muted">
              {goal.description}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-0.5">
          <button type="button" className="btn-text" onClick={onEdit}>
            수정
          </button>
          <button type="button" className="btn-text" onClick={onDelete}>
            삭제
          </button>
        </div>
      </div>
      <GoalProgress goal={goal} />
    </li>
  );
}
