import { Schema, model, models, type Model, type Types } from "mongoose";
import { ownedByUser } from "@/lib/userScope";

export interface GoalDoc {
  _id: Types.ObjectId;
  /** 소유자. lib/userScope.ts의 ownedByUser 플러그인이 관리한다 */
  userId: Types.ObjectId;
  title: string;
  description: string;
  /** 연결된 할 일의 완료율(0–100). lib/progress.ts의 syncGoalProgress가 갱신한다. */
  progress: number;
  createdAt: Date;
  updatedAt: Date;
}

const goalSchema = new Schema<GoalDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: "" },
    progress: { type: Number, default: 0, min: 0, max: 100 },
  },
  { timestamps: true },
);

goalSchema.plugin(ownedByUser);

// 개발 모드 핫리로드에서 모델이 두 번 등록되지 않게 한다.
export const Goal: Model<GoalDoc> =
  (models.Goal as Model<GoalDoc> | undefined) ?? model<GoalDoc>("Goal", goalSchema);
