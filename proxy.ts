import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/authCookies";

/**
 * 세션 쿠키가 없는 화면 요청을 로그인 화면으로 보낸다.
 * 쿠키가 있는지만 본다. 세션이 유효한지는 API(lib/api.ts의 route)가 확인하고 401을 돌려주며,
 * 그러면 화면(lib/client.ts)이 로그인 화면으로 이동한다.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // API(자체 401), 로그인·OAuth 경로, 정적 파일은 제외한다.
  matcher: ["/((?!api/|auth/|login(?:/|$)|_next/static|_next/image|favicon\\.ico).*)"],
};
