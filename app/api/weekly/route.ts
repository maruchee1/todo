import { NextResponse } from "next/server";
import { ApiError, assertExists, isDuplicateKey, parseBody, route } from "@/lib/api";
import { syncGoalProgress } from "@/lib/progress";
import { dateFromString, isDateString, weekStartOf } from "@/lib/utils";
import { weeklyPlanCreateSchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";
import { WeeklyPlan } from "@/models/WeeklyPlan";

function weekParam(value: string): Date {
  if (!isDateString(value)) throw new ApiError(400, "날짜 형식이 올바르지 않습니다");
  return dateFromString(weekStartOf(value));
}

/**
 * GET /api/weekly — 최신 주부터.
 *   ?weekStart=YYYY-MM-DD  그 날짜가 속한 주의 계획만
 *   ?from=YYYY-MM-DD       그 날짜가 속한 주부터 이후의 계획만
 */
export const GET = route(async (request) => {
  const { searchParams } = request.nextUrl;
  const weekStart = searchParams.get("weekStart");
  const from = searchParams.get("from");
  const filter = weekStart
    ? { weekStart: weekParam(weekStart) }
    : from
      ? { weekStart: { $gte: weekParam(from) } }
      : {};
  const plans = await WeeklyPlan.find(filter).sort({ weekStart: -1 }).lean();
  return NextResponse.json(plans);
});

export const POST = route(async (request) => {
  const input = await parseBody(request, weeklyPlanCreateSchema);
  await assertExists(Goal, input.goalId, "연결할 1년 목표를 찾을 수 없습니다");
  // 동시 요청도 막을 수 있도록 unique 인덱스가 만들어진 뒤에 저장한다.
  await WeeklyPlan.init();
  try {
    const plan = await WeeklyPlan.create({
      ...input,
      weekStart: dateFromString(weekStartOf(input.weekStart)),
    });
    if (input.goalId) await syncGoalProgress();
    return NextResponse.json(plan.toObject(), { status: 201 });
  } catch (error) {
    if (isDuplicateKey(error)) throw new ApiError(409, "이미 해당 주의 주간 계획이 있습니다");
    throw error;
  }
});
