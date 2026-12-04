import { NextResponse } from "next/server";
import { found, parseBody, route, toObjectId } from "@/lib/api";
import { syncGoalProgress } from "@/lib/progress";
import { goalSchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";

type Params = { id: string };
const NOT_FOUND = "목표를 찾을 수 없습니다";

export const GET = route<Params>(async (_request, { id }) => {
  const goal = await Goal.findById(toObjectId(id)).lean();
  return NextResponse.json(found(goal, NOT_FOUND));
});

export const PUT = route<Params>(async (request, { id }) => {
  const goal = await Goal.findByIdAndUpdate(
    toObjectId(id),
    await parseBody(request, goalSchema),
    { returnDocument: "after" },
  ).lean();
  return NextResponse.json(found(goal, NOT_FOUND));
});

export const DELETE = route<Params>(async (_request, { id }) => {
  const _id = toObjectId(id);
  found(await Goal.findByIdAndDelete(_id).lean(), NOT_FOUND);
  // 목표를 지워도 할 일과 주간 계획은 남기고 연결만 끊는다.
  await Promise.all([
    Todo.updateMany({ goalId: _id }, { goalId: null }),
    WeeklyPlan.updateMany({ goalId: _id }, { goalId: null }),
  ]);
  // 끊긴 할 일이 주간 계획을 통해 다른 목표에 속하게 될 수 있다.
  await syncGoalProgress();
  return NextResponse.json({ ok: true });
});
