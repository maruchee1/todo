"use client";

import type { WeeklyGoal } from "@/types";

export function WeeklyGoalItem({
  goal,
  onToggle,
}: {
  goal: WeeklyGoal;
  onToggle: (done: boolean) => void;
}) {
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-base hover:bg-surface-soft">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-ink"
          checked={goal.done}
          onChange={(event) => onToggle(event.target.checked)}
        />
        <span className={goal.done ? "text-muted line-through" : ""}>{goal.text}</span>
      </label>
    </li>
  );
}
