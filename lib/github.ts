// GitHub OAuth(웹 애플리케이션 흐름) 도구. 비밀값은 환경 변수에서만 읽는다.

import type { NextRequest } from "next/server";
import { z } from "zod";
import { User } from "@/models/User";
import { isDuplicateKey } from "./api";
import { assignOrphanData } from "./migrations";
import type { AuthUser } from "./userScope";

export const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_USER_URL = "https://api.github.com/user";
/** 공개 프로필(login, avatar_url)만 읽는다. */
export const GITHUB_SCOPE = "read:user";

export function githubConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** 리다이렉트에 쓸 앱 주소. 프록시 뒤에 배포하면 APP_URL로 공개 주소를 지정한다. */
export function appOrigin(request: NextRequest): string {
  return process.env.APP_URL?.replace(/\/+$/, "") || request.nextUrl.origin;
}

/** GitHub OAuth App의 Authorization callback URL과 같아야 한다. */
export const callbackUrl = (request: NextRequest) => `${appOrigin(request)}/auth/github/callback`;

const tokenResponse = z.object({ access_token: z.string().min(1) });
const githubUser = z.object({
  id: z.number(),
  login: z.string().min(1),
  avatar_url: z.string().default(""),
});
export type GithubProfile = z.infer<typeof githubUser>;

export async function exchangeCode(code: string, redirectUri: string): Promise<string> {
  const config = githubConfig();
  if (!config) throw new Error("GITHUB_CLIENT_ID 또는 GITHUB_CLIENT_SECRET이 설정되지 않았습니다");
  const response = await fetch(GITHUB_TOKEN_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  // GitHub는 잘못된 code에도 200과 { error }를 돌려주므로 본문의 access_token으로 판단한다.
  const parsed = tokenResponse.safeParse(await response.json().catch(() => null));
  if (!response.ok || !parsed.success) {
    throw new Error(`GitHub access token 교환 실패 (HTTP ${response.status})`);
  }
  return parsed.data.access_token;
}

export async function fetchGithubProfile(accessToken: string): Promise<GithubProfile> {
  const response = await fetch(GITHUB_USER_URL, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": "todo-planner",
    },
  });
  const parsed = githubUser.safeParse(await response.json().catch(() => null));
  if (!response.ok || !parsed.success) {
    throw new Error(`GitHub 사용자 조회 실패 (HTTP ${response.status})`);
  }
  return parsed.data;
}

/**
 * GitHub 프로필로 사용자를 만들거나 username, avatarUrl을 갱신한다.
 * 첫 번째 사용자가 처음 가입하면 로그인 도입 전의 데이터를 그 사용자에게 귀속시킨다.
 */
export async function upsertGithubUser(profile: GithubProfile): Promise<AuthUser> {
  const fields = { username: profile.login, avatarUrl: profile.avatar_url };
  let user = await User.findOneAndUpdate(
    { githubId: profile.id },
    { $set: fields },
    { returnDocument: "after" },
  ).lean();
  if (!user) {
    try {
      user = (await User.create({ githubId: profile.id, ...fields })).toObject();
      if ((await User.countDocuments()) === 1) await assignOrphanData(user._id);
    } catch (error) {
      // 같은 사용자의 동시 로그인: 먼저 만들어진 문서를 쓴다.
      if (!isDuplicateKey(error)) throw error;
      user = await User.findOne({ githubId: profile.id }).lean();
      if (!user) throw error;
    }
  }
  return { id: user._id, username: user.username, avatarUrl: user.avatarUrl };
}
