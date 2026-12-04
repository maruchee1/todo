import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, cookieOptions } from "@/lib/authCookies";
import { appOrigin } from "@/lib/github";
import { connectDb } from "@/lib/mongodb";
import { deleteSession } from "@/lib/session";

/** POST /auth/logout — DB의 세션 문서를 지우고 세션 쿠키를 만료시킨 뒤 로그인 화면으로 보낸다. */
export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    await connectDb();
    await deleteSession(token);
  }
  // 303: 폼 POST 뒤 GET /login으로 이동한다.
  const response = NextResponse.redirect(new URL("/login", appOrigin(request)), 303);
  response.cookies.set(SESSION_COOKIE, "", cookieOptions(request, "/", 0));
  return response;
}
