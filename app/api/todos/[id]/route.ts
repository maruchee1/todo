import { NextResponse } from "next/server";
import { assertExists, found, parseBody, route, toObjectId } from "@/lib/api";
import { ORDER_KEY_MAX_LENGTH, evenKeys, keyBetween } from "@/lib/fractionalIndex";
import { syncGoalProgress } from "@/lib/progress";
import { dateFromString } from "@/lib/utils";
import { todoPatchSchema, todoUpdateSchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";
import type { TodoStatus } from "@/types";

type Params = { id: string };
const NOT_FOUND = "할 일을 찾을 수 없습니다";

/** 응답에 이 헤더가 있으면 컬럼의 order가 전부 바뀌었으니 목록을 다시 받아야 한다. */
const RENORMALIZED_HEADER = "x-order-renormalized";

async function assertLinks(input: { weeklyPlanId?: string | null; goalId?: string | null }) {
  await Promise.all([
    assertExists(WeeklyPlan, input.weeklyPlanId, "연결할 주간 계획을 찾을 수 없습니다"),
    assertExists(Goal, input.goalId, "연결할 1년 목표를 찾을 수 없습니다"),
  ]);
}

async function keyAtEnd(status: TodoStatus): Promise<string> {
  const last = await Todo.findOne({ status }).sort({ order: -1 }).select("order").lean();
  return keyBetween(last?.order ?? null, null);
}

/** 컬럼의 순서는 그대로 두고 order 키를 짧고 고르게 다시 매긴다. */
async function renormalize(status: TodoStatus): Promise<void> {
  const todos = await Todo.find({ status }).sort({ order: 1 }).select("_id").lean();
  const keys = evenKeys(todos.length);
  await Todo.bulkWrite(
    todos.map((todo, i) => ({
      updateOne: { filter: { _id: todo._id }, update: { $set: { order: keys[i] } } },
    })),
  );
}

export const GET = route<Params>(async (_request, { id }) => {
  const todo = await Todo.findById(toObjectId(id)).lean();
  return NextResponse.json(found(todo, NOT_FOUND));
});

/** 내용 수정. 제목은 필수이고 나머지는 보낸 필드만 바꾼다. 상태와 순서는 PATCH로 바꾼다. */
export const PUT = route<Params>(async (request, { id }) => {
  const { dueDate, ...input } = await parseBody(request, todoUpdateSchema);
  await assertLinks(input);
  const todo = found(await Todo.findById(toObjectId(id)), NOT_FOUND);
  todo.set(input);
  if (dueDate !== undefined) todo.dueDate = dueDate ? dateFromString(dueDate) : null;
  await todo.save();
  await syncGoalProgress();
  return NextResponse.json(todo.toObject());
});

/** 드래그 이동(status, order)과 요일 배치(dayOfWeek, weeklyPlanId). */
export const PATCH = route<Params>(async (request, { id }) => {
  const patch = await parseBody(request, todoPatchSchema);
  await assertLinks(patch);
  const todo = found(await Todo.findById(toObjectId(id)), NOT_FOUND);

  const statusChanged = patch.status !== undefined && patch.status !== todo.status;
  todo.set(patch);
  // 순서 없이 상태만 바꾸면 새 컬럼의 맨 끝으로 보낸다.
  if (statusChanged && patch.order === undefined) todo.order = await keyAtEnd(todo.status);
  await todo.save();

  const renormalized = todo.order.length > ORDER_KEY_MAX_LENGTH;
  if (renormalized) await renormalize(todo.status);
  if (statusChanged || patch.weeklyPlanId !== undefined) await syncGoalProgress();

  const saved = renormalized ? await Todo.findById(todo._id).lean() : todo.toObject();
  return NextResponse.json(saved, {
    headers: renormalized ? { [RENORMALIZED_HEADER]: "1" } : undefined,
  });
});

export const DELETE = route<Params>(async (_request, { id }) => {
  found(await Todo.findByIdAndDelete(toObjectId(id)).lean(), NOT_FOUND);
  await syncGoalProgress();
  return NextResponse.json({ ok: true });
});
