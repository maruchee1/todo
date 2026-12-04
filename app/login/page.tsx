import { Suspense } from "react";
import { LoginError } from "./LoginError";

export const metadata = { title: "로그인 | 할일 + 계획" };

export default function LoginPage() {
  return (
    <div className="mx-auto mt-16 max-w-sm rounded-lg border border-slate-200 bg-white p-6 text-center shadow-sm">
      <h2 className="text-xl font-semibold">할일 + 계획</h2>
      <p className="mt-2 text-sm text-slate-600">GitHub 계정으로 로그인하면 내 할 일만 보입니다.</p>
      <Suspense>
        <LoginError />
      </Suspense>
      {/* OAuth 리다이렉트는 서버 라우트가 처리하므로 Link 대신 전체 페이지 이동을 쓴다. */}
      <a
        href="/auth/github"
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
      >
        GitHub로 로그인
      </a>
    </div>
  );
}
