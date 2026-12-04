import type { LoadState } from "@/lib/hooks";

/** 데이터를 불러오는 동안과 실패했을 때의 화면. 준비되면 children을 보여준다. */
export function LoadGate({ state, children }: { state: LoadState; children: React.ReactNode }) {
  if (state.status === "loading") {
    return (
      <p role="status" className="py-12 text-center text-sm text-slate-500">
        불러오는 중…
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <div className="card mx-auto mt-8 max-w-md text-center">
        <p role="alert" className="font-medium">
          {state.error}
        </p>
        <p className="mt-2 text-sm text-slate-600">
          데이터베이스가 실행 중인지 확인하세요. 로컬 DB는{" "}
          <code className="rounded bg-slate-100 px-1">npm run db</code>로 실행합니다.
        </p>
        <button type="button" className="btn-primary mt-4" onClick={() => location.reload()}>
          다시 시도
        </button>
      </div>
    );
  }
  return children;
}
