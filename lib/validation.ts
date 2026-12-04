// API 요청 본문 스키마. 서버 전용 (mongoose에 의존한다).

import { Types } from "mongoose";
import { z } from "zod";
import { MAX_WEEKLY_GOALS, PRIORITIES, TODO_STATUSES } from "@/types";
import { ORDER_KEY_PATTERN } from "./fractionalIndex";
import { isDateString } from "./utils";

const title = (max: number) =>
  z
    .string("제목을 입력하세요")
    .trim()
    .min(1, "제목을 입력하세요")
    .max(max, `제목은 ${max}자 이하로 입력하세요`);

const longText = z.string().max(5000, "내용은 5000자 이하로 입력하세요");
const dateString = z.string().refine(isDateString, "날짜 형식이 올바르지 않습니다");
const reference = z
  .string()
  .refine((id) => Types.ObjectId.isValid(id), "잘못된 id입니다")
  .nullable();
const dayOfWeek = z.number().int().min(0).max(6).nullable();

export const goalSchema = z.object({
  title: title(100),
  description: longText.default(""),
});

const weeklyGoals = z
  .array(
    z.object({
      text: z
        .string()
        .trim()
        .min(1, "주간 목표 내용을 입력하세요")
        .max(200, "주간 목표는 200자 이하로 입력하세요"),
      done: z.boolean().default(false),
    }),
  )
  .max(MAX_WEEKLY_GOALS, `주간 목표는 최대 ${MAX_WEEKLY_GOALS}개까지 입력할 수 있습니다`);

export const weeklyPlanCreateSchema = z.object({
  weekStart: dateString,
  goals: weeklyGoals.default([]),
  memo: longText.default(""),
  goalId: reference.default(null),
});

export const weeklyPlanUpdateSchema = z.object({
  goals: weeklyGoals.optional(),
  memo: longText.optional(),
  retrospective: longText.optional(),
  goalId: reference.optional(),
});

export const weeklyGoalToggleSchema = z.object({
  index: z.number().int().min(0),
  done: z.boolean(),
});

const todoFields = {
  title: title(200),
  description: longText,
  priority: z.enum(PRIORITIES),
  dueDate: dateString.nullable(),
  dayOfWeek,
  weeklyPlanId: reference,
  goalId: reference,
};

export const todoCreateSchema = z.object({
  title: todoFields.title,
  description: todoFields.description.default(""),
  status: z.enum(TODO_STATUSES).default("todo"),
  priority: todoFields.priority.default("medium"),
  dueDate: todoFields.dueDate.default(null),
  dayOfWeek: todoFields.dayOfWeek.default(null),
  weeklyPlanId: todoFields.weeklyPlanId.default(null),
  goalId: todoFields.goalId.default(null),
});

/** PUT: 제목은 필수, 나머지는 보낸 필드만 바꾼다. */
export const todoUpdateSchema = z.object({
  title: todoFields.title,
  description: todoFields.description.optional(),
  priority: todoFields.priority.optional(),
  dueDate: todoFields.dueDate.optional(),
  dayOfWeek: todoFields.dayOfWeek.optional(),
  weeklyPlanId: todoFields.weeklyPlanId.optional(),
  goalId: todoFields.goalId.optional(),
});

/** PATCH: 드래그 이동(status/order)과 요일 배치. */
export const todoPatchSchema = z
  .object({
    status: z.enum(TODO_STATUSES).optional(),
    order: z.string().regex(ORDER_KEY_PATTERN, "order 형식이 올바르지 않습니다").optional(),
    dayOfWeek: dayOfWeek.optional(),
    weeklyPlanId: reference.optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, "변경할 값을 보내세요");
