import { Schema, model, models, type Model, type Types } from "mongoose";

export interface UserDoc {
  _id: Types.ObjectId;
  /** GitHub 사용자 id. username은 바뀔 수 있으므로 이 값으로 사용자를 찾는다. */
  githubId: number;
  /** GitHub login */
  username: string;
  /** GitHub avatar_url */
  avatarUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    githubId: { type: Number, required: true, unique: true },
    username: { type: String, required: true },
    avatarUrl: { type: String, default: "" },
  },
  { timestamps: true },
);

export const User: Model<UserDoc> =
  (models.User as Model<UserDoc> | undefined) ?? model<UserDoc>("User", userSchema);
