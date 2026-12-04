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
      <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
        <input
          type="checkbox"
          className="size-4 accent-indigo-600"
          checked={goal.done}
          onChange={(event) => onToggle(event.target.checked)}
        />
        <span className={goal.done ? "text-slate-500 line-through" : ""}>{goal.text}</span>
      </label>
    </li>
  );
}
