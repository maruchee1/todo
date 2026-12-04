import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { currentUser } from "@/lib/userScope";

/** GET /api/auth/me — 로그인한 사용자의 GitHub username과 avatar_url. 로그인하지 않았으면 401. */
export const GET = route(async () => {
  const { username, avatarUrl } = currentUser();
  return NextResponse.json({ username, avatarUrl });
});
