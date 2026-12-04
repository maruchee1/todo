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
      className="card block space-y-2 hover:border-indigo-300"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">{weekRangeLabel(toDateString(plan.weekStart))}</h3>
        {isCurrent && <Badge className="bg-indigo-100 text-indigo-700">이번 주</Badge>}
        {goalTitle && <Badge>{goalTitle}</Badge>}
      </div>
      <ProgressBar
        label={`주간 목표 ${done}/${plan.goals.length} 달성`}
        value={percent(done, plan.goals.length)}
      />
      {plan.memo && <p className="truncate text-sm text-slate-600">{plan.memo}</p>}
    </Link>
  );
}
