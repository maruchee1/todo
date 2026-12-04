"use client";

import { useSearchParams } from "next/navigation";

const MESSAGES: Record<string, string> = {
  config: "서버에 GitHub OAuth 설정(GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET)이 없습니다.",
  state: "로그인 요청이 만료되었거나 올바르지 않습니다. 다시 시도하세요.",
  denied: "GitHub 로그인이 취소되었습니다.",
  github: "GitHub에서 사용자 정보를 가져오지 못했습니다. 다시 시도하세요.",
};

export function LoginError() {
  const error = useSearchParams().get("error");
  if (!error) return null;
  return (
    <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
      {MESSAGES[error] ?? "로그인하지 못했습니다. 다시 시도하세요."}
    </p>
  );
}
