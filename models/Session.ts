import { Schema, model, models, type Model, type Types } from "mongoose";

export interface SessionDoc {
  _id: Types.ObjectId;
  /** 쿠키에 담긴 토큰의 SHA-256. 토큰 원문은 저장하지 않는다. */
  tokenHash: string;
  userId: Types.ObjectId;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<SessionDoc>(
  {
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// 만료된 세션은 MongoDB가 지운다. 조회할 때도 만료 시각을 확인한다.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session: Model<SessionDoc> =
  (models.Session as Model<SessionDoc> | undefined) ??
  model<SessionDoc>("Session", sessionSchema);
