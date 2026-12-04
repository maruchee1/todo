import { NextResponse } from "next/server";
import { ApiError, assertExists, parseBody, route, toObjectId } from "@/lib/api";
import { keyBetween } from "@/lib/fractionalIndex";
import { syncGoalProgress } from "@/lib/progress";
import { dateFromString } from "@/lib/utils";
import { todoCreateSchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";
import { TODO_STATUSES, type TodoStatus } from "@/types";

/** GET /api/todos?status=&weeklyPlanId=&goalId= — status, order 순. */
export const GET = route(async (request) => {
  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const weeklyPlanId = searchParams.get("weeklyPlanId");
  const goalId = searchParams.get("goalId");
  if (status && !TODO_STATUSES.includes(status as TodoStatus)) {
    throw new ApiError(400, "status 값이 올바르지 않습니다");
  }
  const todos = await Todo.find({
    ...(status ? { status: status as TodoStatus } : {}),
    ...(weeklyPlanId ? { weeklyPlanId: toObjectId(weeklyPlanId) } : {}),
    ...(goalId ? { goalId: toObjectId(goalId) } : {}),
  })
    .sort({ status: 1, order: 1 })
    .lean();
  return NextResponse.json(todos);
});

export const POST = route(async (request) => {
  const input = await parseBody(request, todoCreateSchema);
  await Promise.all([
    assertExists(WeeklyPlan, input.weeklyPlanId, "연결할 주간 계획을 찾을 수 없습니다"),
    assertExists(Goal, input.goalId, "연결할 1년 목표를 찾을 수 없습니다"),
  ]);
  // 새 할 일은 컬럼의 맨 끝에 놓는다.
  const last = await Todo.findOne({ status: input.status }).sort({ order: -1 }).select("order").lean();
  const todo = await Todo.create({
    ...input,
    dueDate: input.dueDate ? dateFromString(input.dueDate) : null,
    order: keyBetween(last?.order ?? null, null),
  });
  await syncGoalProgress();
  return NextResponse.json(todo.toObject(), { status: 201 });
});
