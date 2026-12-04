// DB 세션: 쿠키에는 무작위 토큰을, DB에는 그 해시를 둔다. 로그아웃하면 DB 문서를 지운다.

import { createHash, randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import { Session } from "@/models/Session";
import { User } from "@/models/User";
import { SESSION_MAX_AGE_SECONDS } from "./authCookies";
import type { AuthUser } from "./userScope";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** 세션을 만들고 쿠키에 넣을 토큰을 돌려준다. */
export async function createSession(userId: Types.ObjectId): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await Session.create({
    tokenHash: hashToken(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000),
  });
  return token;
}

/** 유효한 세션의 사용자. 토큰이 없거나 만료·삭제되었으면 null. */
export async function findSessionUser(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const session = await Session.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  })
    .select("userId")
    .lean();
  if (!session) return null;
  const user = await User.findById(session.userId).select("username avatarUrl").lean();
  return user && { id: user._id, username: user.username, avatarUrl: user.avatarUrl };
}

export async function deleteSession(token: string | undefined): Promise<void> {
  if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
}
