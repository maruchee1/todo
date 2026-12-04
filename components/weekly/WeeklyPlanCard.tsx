import Link from "next/link";
import { Badge } from "@/components/shared/Badge";
import { percent, toDateString, weekRangeLabel } from "@/lib/utils";
import type { WeeklyPlan } from "@/types";
import { ProgressBar } from "./ProgressBar";

export function WeeklyPlanCard({
  plan,
  goalTitle,
  isCurrent,
}: {
  plan: WeeklyPlan;
  /** 연결된 1년 목표 제목 */
  goalTitle?: string;
  isCurrent: boolean;
}) {
  const done = plan.goals.filter((g) => g.done).length;
  return (
    <Link
      href={`/weekly/${plan._id}`}
      data-testid="weekly-plan-card"
      className="card block space-y-3 hover:shadow-float"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">{weekRangeLabel(toDateString(plan.weekStart))}</h3>
        {isCurrent && <Badge className="bg-ink text-white">이번 주</Badge>}
        {goalTitle && <Badge>{goalTitle}</Badge>}
      </div>
      <ProgressBar
        label={`주간 목표 ${done}/${plan.goals.length} 달성`}
        value={percent(done, plan.goals.length)}
      />
      {plan.memo && <p className="truncate text-sm text-muted">{plan.memo}</p>}
    </Link>
  );
}
