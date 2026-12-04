import { PRIORITY_LABELS, type Priority } from "@/types";
import { Badge } from "./Badge";

const STYLES: Record<Priority, string> = {
  high: "bg-error-soft text-error",
  medium: "bg-surface-strong text-ink",
  low: "border border-hairline text-muted",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge className={STYLES[priority]}>{PRIORITY_LABELS[priority]}</Badge>;
}
