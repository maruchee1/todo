import { ProgressBar } from "@/components/weekly/ProgressBar";
import type { Goal } from "@/types";

/** 목표에 연결된 할 일의 완료율. */
export function GoalProgress({ goal }: { goal: Goal }) {
  return <ProgressBar label="연결된 할 일 완료율" value={goal.progress} />;
}
