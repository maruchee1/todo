// API가 주고받는 JSON 형태. ObjectId와 Date는 문자열이다.

export const TODO_STATUSES = ["todo", "doing", "done"] as const;
export type TodoStatus = (typeof TODO_STATUSES)[number];

export const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const MAX_WEEKLY_GOALS = 5;

export const STATUS_LABELS: Record<TodoStatus, string> = {
  todo: "할 일",
  doing: "진행 중",
  done: "완료",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export interface Goal {
  _id: string;
  title: string;
  description: string;
  /** 연결된 할 일의 완료율, 0–100 */
  progress: number;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyGoal {
  _id: string;
  text: string;
  done: boolean;
}

export interface WeeklyPlan {
  _id: string;
  /** 해당 주 월요일의 ISO 날짜 */
  weekStart: string;
  goals: WeeklyGoal[];
  memo: string;
  retrospective: string;
  goalId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Todo {
  _id: string;
  title: string;
  description: string;
  status: TodoStatus;
  priority: Priority;
  /** ISO 날짜 */
  dueDate: string | null;
  /** 0 = 일요일 … 6 = 토요일 */
  dayOfWeek: number | null;
  /** fractional index. 문자 코드 순서로 정렬한다 */
  order: string;
  weeklyPlanId: string | null;
  goalId: string | null;
  createdAt: string;
  updatedAt: string;
}

// 요청 본문

export interface GoalInput {
  title: string;
  description?: string;
}

export interface WeeklyGoalInput {
  text: string;
  done?: boolean;
}

export interface WeeklyPlanInput {
  /** YYYY-MM-DD. 그 날짜가 속한 주의 계획을 만든다 */
  weekStart: string;
  goals?: WeeklyGoalInput[];
  memo?: string;
  goalId?: string | null;
}

export type WeeklyPlanUpdate = Partial<Omit<WeeklyPlanInput, "weekStart">> & {
  retrospective?: string;
};

export interface TodoInput {
  title: string;
  description?: string;
  status?: TodoStatus;
  priority?: Priority;
  /** YYYY-MM-DD */
  dueDate?: string | null;
  dayOfWeek?: number | null;
  weeklyPlanId?: string | null;
  goalId?: string | null;
}

export interface TodoPatch {
  status?: TodoStatus;
  order?: string;
  dayOfWeek?: number | null;
  weeklyPlanId?: string | null;
}
