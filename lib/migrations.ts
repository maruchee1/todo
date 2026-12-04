// 로그인 도입 전의 데이터(소유자 없음)를 사용자에게 귀속시킨다.
// 사용자 범위 플러그인을 거치지 않도록 model.collection(드라이버)을 직접 쓴다.
// scripts/migrate-todos-user.mjs가 같은 작업을 명령줄에서 한다. 바꾸면 둘 다 바꿀 것.

import type { Types } from "mongoose";
import { Goal } from "@/models/Goal";
import { Todo } from "@/models/Todo";
import { WeeklyPlan } from "@/models/WeeklyPlan";

/** 로그인 도입 전 WeeklyPlan의 전역 weekStart 고유 인덱스. 사용자별 {userId, weekStart}로 바뀌었다. */
const LEGACY_WEEK_INDEX = "weekStart_1";

export interface MigrationResult {
  todos: number;
  goals: number;
  weeklyPlans: number;
}

/** userId가 없는 할 일, 목표, 주간 계획을 userId에게 귀속시킨다. 여러 번 실행해도 결과가 같다. */
export async function assignOrphanData(userId: Types.ObjectId): Promise<MigrationResult> {
  await dropLegacyWeekIndex();
  const orphan = { userId: null };
  const assign = { $set: { userId } };
  const [todos, goals, weeklyPlans] = await Promise.all([
    Todo.collection.updateMany(orphan, assign),
    Goal.collection.updateMany(orphan, assign),
    WeeklyPlan.collection.updateMany(orphan, assign),
  ]);
  return {
    todos: todos.modifiedCount,
    goals: goals.modifiedCount,
    weeklyPlans: weeklyPlans.modifiedCount,
  };
}

async function dropLegacyWeekIndex(): Promise<void> {
  const indexes = await WeeklyPlan.collection.indexes().catch(() => []);
  if (indexes.some((index) => index.name === LEGACY_WEEK_INDEX)) {
    await WeeklyPlan.collection.dropIndex(LEGACY_WEEK_INDEX);
  }
}
