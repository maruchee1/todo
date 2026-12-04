import { Schema, model, models, type Model, type Types } from "mongoose";
import { ownedByUser } from "@/lib/userScope";
import { MAX_WEEKLY_GOALS } from "@/types";

export interface WeeklyGoalSubdoc {
  _id: Types.ObjectId;
  text: string;
  done: boolean;
}

export interface WeeklyPlanDoc {
  _id: Types.ObjectId;
  /** 소유자. lib/userScope.ts의 ownedByUser 플러그인이 관리한다 */
  userId: Types.ObjectId;
  /** 해당 주 월요일의 UTC 자정 */
  weekStart: Date;
  goals: WeeklyGoalSubdoc[];
  memo: string;
  retrospective: string;
  goalId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const weeklyGoalSchema = new Schema<WeeklyGoalSubdoc>({
  text: { type: String, required: true, trim: true, maxlength: 200 },
  done: { type: Boolean, default: false },
});

const weeklyPlanSchema = new Schema<WeeklyPlanDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    weekStart: { type: Date, required: true },
    goals: {
      type: [weeklyGoalSchema],
      default: [],
      validate: {
        validator: (goals: unknown[]) => goals.length <= MAX_WEEKLY_GOALS,
        message: `주간 목표는 최대 ${MAX_WEEKLY_GOALS}개까지 입력할 수 있습니다`,
      },
    },
    memo: { type: String, default: "" },
    retrospective: { type: String, default: "" },
    goalId: { type: Schema.Types.ObjectId, ref: "Goal", default: null },
  },
  { timestamps: true },
);

weeklyPlanSchema.plugin(ownedByUser);
// 같은 사용자의 같은 주 계획은 하나만 둔다.
weeklyPlanSchema.index({ userId: 1, weekStart: 1 }, { unique: true });

export const WeeklyPlan: Model<WeeklyPlanDoc> =
  (models.WeeklyPlan as Model<WeeklyPlanDoc> | undefined) ??
  model<WeeklyPlanDoc>("WeeklyPlan", weeklyPlanSchema);
