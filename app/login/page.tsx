import { Suspense } from "react";
import { LoginError } from "./LoginError";

export const metadata = { title: "로그인 | 할일 + 계획" };

export default function LoginPage() {
  return (
    <div className="card mx-auto mt-8 max-w-sm text-center shadow-float">
      <h2 className="section-title">할일 + 계획</h2>
      <p className="mt-2 text-sm text-muted">GitHub 계정으로 로그인하면 내 할 일만 보입니다.</p>
      <Suspense>
        <LoginError />
      </Suspense>
      {/* OAuth 리다이렉트는 서버 라우트가 처리하므로 Link 대신 전체 페이지 이동을 쓴다. */}
      <a
        href="/auth/github"
        className="btn-primary mt-6 w-full"
      >
        GitHub로 로그인
      </a>
    </div>
  );
}
