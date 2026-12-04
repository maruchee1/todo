"use client";

import dynamic from "next/dynamic";

/** dnd-kit은 브라우저에서만 동작하므로 칸반 보드는 서버 렌더링하지 않는다. */
export const KanbanBoardLazy = dynamic(
  () => import("./KanbanBoard").then((module) => module.KanbanBoard),
  {
    ssr: false,
    loading: () => (
      <p role="status" className="py-8 text-center text-sm text-slate-500">
        칸반 보드를 불러오는 중…
      </p>
    ),
  },
);
