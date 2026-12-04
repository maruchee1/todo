import { PRIORITY_LABELS, type Priority } from "@/types";
import { Badge } from "./Badge";

const STYLES: Record<Priority, string> = {
  high: "bg-red-100 font-medium text-red-700",
  medium: "bg-amber-100 font-medium text-amber-800",
  low: "bg-slate-100 font-medium text-slate-600",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge className={STYLES[priority]}>{PRIORITY_LABELS[priority]}</Badge>;
}
