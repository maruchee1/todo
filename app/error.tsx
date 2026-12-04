"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="card mx-auto mt-12 max-w-md text-center">
      <h2 className="font-semibold">화면을 불러오지 못했습니다</h2>
      <p className="mt-2 text-sm text-muted">
        데이터베이스가 실행 중인지 확인한 뒤 다시 시도하세요. 로컬 DB는{" "}
        <code className="rounded bg-surface-strong px-1">npm run db</code>로 실행합니다.
      </p>
      <button type="button" className="btn-primary mt-4" onClick={() => retry()}>
        다시 시도
      </button>
    </div>
  );
}
