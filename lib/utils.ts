// 한 주는 월요일에 시작하고, 날짜 경계는 한국 시간(UTC+9, 서머타임 없음) 기준이다.
// 화면과 API 사이에서 날짜는 "YYYY-MM-DD" 문자열로 주고받고, DB에는 그 날짜의 UTC 자정으로 저장한다.

import type { Todo, TodoStatus } from "@/types";

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 화면에 보여주는 요일 순서(월~일)와 Todo.dayOfWeek 값(0 = 일요일 … 6 = 토요일). */
export const WEEK_DAYS = [
  { day: 1, label: "월" },
  { day: 2, label: "화" },
  { day: 3, label: "수" },
  { day: 4, label: "목" },
  { day: 5, label: "금" },
  { day: 6, label: "토" },
  { day: 0, label: "일" },
] as const;

export function isDateString(value: string): boolean {
  return DATE_PATTERN.test(value) && !Number.isNaN(dateFromString(value).getTime());
}

/** "YYYY-MM-DD" → 그 날짜의 UTC 자정. */
export function dateFromString(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

/** Date 또는 ISO 문자열 → "YYYY-MM-DD". */
export function toDateString(value: Date | string): string {
  return (typeof value === "string" ? value : value.toISOString()).slice(0, 10);
}

/** 주어진 시각의 한국 날짜. */
export function todayString(now: Date): string {
  return toDateString(new Date(now.getTime() + KST_OFFSET_MS));
}

/** 날짜가 속한 주의 월요일. */
export function weekStartOf(date: string): string {
  const day = dateFromString(date);
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return toDateString(new Date(day.getTime() - sinceMonday * DAY_MS));
}

/** 주어진 시각이 속한 주의 월요일 (KST). */
export function getWeekStart(now: Date): string {
  return weekStartOf(todayString(now));
}

/** 월요일부터 일요일까지 7개 날짜. */
export function getWeekDays(weekStart: string): string[] {
  const start = dateFromString(weekStart).getTime();
  return Array.from({ length: 7 }, (_, i) => toDateString(new Date(start + i * DAY_MS)));
}

export function addWeeks(weekStart: string, weeks: number): string {
  return toDateString(new Date(dateFromString(weekStart).getTime() + weeks * 7 * DAY_MS));
}

/** "2026-11-30 ~ 2026-12-06" */
export function weekRangeLabel(weekStart: string): string {
  const days = getWeekDays(weekStart);
  return `${days[0]} ~ ${days[6]}`;
}

/** 완료 비율(%)을 정수로 반환한다. 전체가 0이면 0. */
export function percent(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

/** order 키는 로케일 비교가 아니라 문자 코드 순서로 비교해야 한다. */
export function compareOrder(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 칸반 컬럼에 보이는 순서: High 우선순위를 위에 고정하고, 그 안에서는 order 순. */
export function columnTodos(todos: Todo[], status: TodoStatus): Todo[] {
  return todos
    .filter((todo) => todo.status === status)
    .sort(
      (a, b) =>
        Number(b.priority === "high") - Number(a.priority === "high") ||
        compareOrder(a.order, b.order),
    );
}

/** 마감일이 지났고 아직 완료하지 않은 할 일. */
export function isOverdue(todo: Pick<Todo, "dueDate" | "status">, today: string): boolean {
  return Boolean(todo.dueDate) && todo.status !== "done" && toDateString(todo.dueDate!) < today;
}
