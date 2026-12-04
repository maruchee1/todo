import { Goal } from "@/models/Goal";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";
import { percent } from "./utils";

/**
 * 모든 1년 목표의 progress를 다시 계산해 저장한다.
 * 할 일은 직접 연결된 목표(todo.goalId)에, 없으면 주간 계획이 연결된 목표(weeklyPlan.goalId)에 속한다.
 * 할 일이나 주간 계획의 연결·상태가 바뀔 때마다 호출한다.
 */
export async function syncGoalProgress(): Promise<void> {
  const [goals, plans] = await Promise.all([
    Goal.find().select("progress").lean(),
    WeeklyPlan.find({ goalId: { $ne: null } }).select("goalId").lean(),
  ]);
  const goalOfPlan = new Map(plans.map((p) => [p._id.toString(), p.goalId!.toString()]));
  const todos = await Todo.find({
    $or: [{ goalId: { $ne: null } }, { weeklyPlanId: { $in: plans.map((p) => p._id) } }],
  })
    .select("status goalId weeklyPlanId")
    .lean();

  const counts = new Map<string, { done: number; total: number }>();
  for (const todo of todos) {
    const goalId = todo.goalId?.toString() ?? goalOfPlan.get(todo.weeklyPlanId?.toString() ?? "");
    if (!goalId) continue;
    const count = counts.get(goalId) ?? { done: 0, total: 0 };
    count.total += 1;
    if (todo.status === "done") count.done += 1;
    counts.set(goalId, count);
  }

  const updates = goals.flatMap((goal) => {
    const { done, total } = counts.get(goal._id.toString()) ?? { done: 0, total: 0 };
    const progress = percent(done, total);
    return progress === goal.progress
      ? []
      : [{ updateOne: { filter: { _id: goal._id }, update: { $set: { progress } } } }];
  });
  if (updates.length > 0) await Goal.bulkWrite(updates);
}
