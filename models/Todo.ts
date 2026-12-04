import { Schema, model, models, type Model, type Types } from "mongoose";
import { ownedByUser } from "@/lib/userScope";
import { PRIORITIES, TODO_STATUSES, type Priority, type TodoStatus } from "@/types";

export interface TodoDoc {
  _id: Types.ObjectId;
  /** 소유자. lib/userScope.ts의 ownedByUser 플러그인이 정하고 모든 쿼리에 조건으로 붙인다 */
  userId: Types.ObjectId;
  title: string;
  description: string;
  status: TodoStatus;
  priority: Priority;
  dueDate: Date | null;
  /** 0 = 일요일 … 6 = 토요일 */
  dayOfWeek: number | null;
  /** fractional index 문자열. 같은 status 안에서 사전순으로 정렬한다 */
  order: string;
  weeklyPlanId: Types.ObjectId | null;
  goalId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const todoSchema = new Schema<TodoDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "" },
    status: { type: String, enum: TODO_STATUSES, default: "todo", required: true },
    priority: { type: String, enum: PRIORITIES, default: "medium", required: true },
    dueDate: { type: Date, default: null },
    dayOfWeek: { type: Number, min: 0, max: 6, default: null },
    order: { type: String, required: true },
    weeklyPlanId: { type: Schema.Types.ObjectId, ref: "WeeklyPlan", default: null },
    goalId: { type: Schema.Types.ObjectId, ref: "Goal", default: null },
  },
  { timestamps: true },
);

todoSchema.plugin(ownedByUser);

todoSchema.index({ status: 1, order: 1 });
todoSchema.index({ userId: 1, status: 1, order: 1 });
todoSchema.index({ weeklyPlanId: 1 });
todoSchema.index({ goalId: 1 });

export const Todo: Model<TodoDoc> =
  (models.Todo as Model<TodoDoc> | undefined) ?? model<TodoDoc>("Todo", todoSchema);
