import { NextResponse } from "next/server";
import { ApiError, assertExists, found, parseBody, route, toObjectId } from "@/lib/api";
import { syncGoalProgress } from "@/lib/progress";
import { weeklyGoalToggleSchema, weeklyPlanUpdateSchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";

type Params = { id: string };
const NOT_FOUND = "주간 계획을 찾을 수 없습니다";

export const GET = route<Params>(async (_request, { id }) => {
  const plan = await WeeklyPlan.findById(toObjectId(id)).lean();
  return NextResponse.json(found(plan, NOT_FOUND));
});

/** 보낸 필드만 바꾼다. goals를 보내면 목록 전체를 교체한다. */
export const PUT = route<Params>(async (request, { id }) => {
  const input = await parseBody(request, weeklyPlanUpdateSchema);
  await assertExists(Goal, input.goalId, "연결할 1년 목표를 찾을 수 없습니다");
  const plan = found(await WeeklyPlan.findById(toObjectId(id)), NOT_FOUND);
  plan.set(input);
  await plan.save();
  if (input.goalId !== undefined) await syncGoalProgress();
  return NextResponse.json(plan.toObject());
});

/** goals[index].done 토글. */
export const PATCH = route<Params>(async (request, { id }) => {
  const { index, done } = await parseBody(request, weeklyGoalToggleSchema);
  const plan = await WeeklyPlan.findOneAndUpdate(
    { _id: toObjectId(id), [`goals.${index}`]: { $exists: true } },
    { $set: { [`goals.${index}.done`]: done } },
    { returnDocument: "after" },
  ).lean();
  if (!plan) {
    found(await WeeklyPlan.exists({ _id: id }), NOT_FOUND);
    throw new ApiError(400, "해당 순번의 주간 목표가 없습니다");
  }
  return NextResponse.json(plan);
});

export const DELETE = route<Params>(async (_request, { id }) => {
  const _id = toObjectId(id);
  found(await WeeklyPlan.findByIdAndDelete(_id).lean(), NOT_FOUND);
  // 계획을 지워도 할 일은 남기고 연결과 요일 배치만 끊는다.
  await Todo.updateMany({ weeklyPlanId: _id }, { weeklyPlanId: null, dayOfWeek: null });
  await syncGoalProgress();
  return NextResponse.json({ ok: true });
});
