// 인증 쿠키 이름과 옵션. proxy.ts에서도 쓰므로 DB 모듈에 의존하지 않는다.

import type { NextRequest } from "next/server";

export const SESSION_COOKIE = "session";
export const OAUTH_STATE_COOKIE = "oauth_state";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * 앱 주소가 HTTPS일 때만 Secure를 붙인다 (로컬 http 개발 서버에서도 쿠키가 동작하도록).
 * TLS를 종료하는 프록시 뒤에서는 요청이 http로 보이므로 APP_URL을 우선한다.
 */
export function cookieOptions(request: NextRequest, path: string, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: (process.env.APP_URL || request.nextUrl.origin).startsWith("https:"),
    path,
    maxAge,
  };
}
