import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  cookieOptions,
} from "@/lib/authCookies";
import {
  appOrigin,
  callbackUrl,
  exchangeCode,
  fetchGithubProfile,
  upsertGithubUser,
} from "@/lib/github";
import { connectDb } from "@/lib/mongodb";
import { createSession } from "@/lib/session";

const sameState = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** 로그인 화면으로 돌려보내고 일회용 state 쿠키를 지운다. */
function redirect(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, appOrigin(request)), 302);
  response.cookies.set(OAUTH_STATE_COOKIE, "", cookieOptions(request, "/auth/github", 0));
  return response;
}

/**
 * GET /auth/github/callback — state를 확인하고 code를 access token으로 바꾼 뒤
 * GitHub 사용자(username, avatar_url)를 저장하고 세션 쿠키를 설정한다.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  if (searchParams.has("error")) return redirect(request, "/login?error=denied");

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const expected = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!code || !state || !expected || !sameState(state, expected)) {
    return redirect(request, "/login?error=state");
  }

  let sessionToken: string;
  try {
    await connectDb();
    const accessToken = await exchangeCode(code, callbackUrl(request));
    const user = await upsertGithubUser(await fetchGithubProfile(accessToken));
    sessionToken = await createSession(user.id);
  } catch (error) {
    console.error(error);
    return redirect(request, "/login?error=github");
  }

  const response = redirect(request, "/");
  response.cookies.set(
    SESSION_COOKIE,
    sessionToken,
    cookieOptions(request, "/", SESSION_MAX_AGE_SECONDS),
  );
  return response;
}
