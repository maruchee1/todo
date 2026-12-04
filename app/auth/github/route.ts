import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_STATE_COOKIE, cookieOptions } from "@/lib/authCookies";
import {
  GITHUB_AUTHORIZE_URL,
  GITHUB_SCOPE,
  appOrigin,
  callbackUrl,
  githubConfig,
} from "@/lib/github";

/** 로그인 요청의 유효 시간. 이 안에 GitHub에서 돌아와야 한다. */
const STATE_MAX_AGE_SECONDS = 10 * 60;

/** GET /auth/github — CSRF 방지용 state를 쿠키에 두고 GitHub 인가 페이지로 보낸다. */
export function GET(request: NextRequest) {
  const config = githubConfig();
  if (!config) {
    console.error("GITHUB_CLIENT_ID 또는 GITHUB_CLIENT_SECRET이 설정되지 않았습니다");
    return NextResponse.redirect(new URL("/login?error=config", appOrigin(request)), 302);
  }
  const state = randomBytes(16).toString("base64url");
  const url = new URL(GITHUB_AUTHORIZE_URL);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", callbackUrl(request));
  url.searchParams.set("scope", GITHUB_SCOPE);
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "true");

  const response = NextResponse.redirect(url, 302);
  response.cookies.set(
    OAUTH_STATE_COOKIE,
    state,
    cookieOptions(request, "/auth/github", STATE_MAX_AGE_SECONDS),
  );
  return response;
}
