"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { errorMessage } from "./client";
import { getWeekStart, todayString } from "./utils";

const subscribe = () => () => {};

/**
 * 오늘 날짜와 이번 주 월요일 (KST, "YYYY-MM-DD").
 * 서버 렌더링 때는 null이다. 현재 시각은 요청마다 달라서 미리 렌더링할 수 없다.
 */
export function useToday(): { today: string; weekStart: string } | null {
  const today = useSyncExternalStore(
    subscribe,
    () => todayString(new Date()),
    () => null,
  );
  return today ? { today, weekStart: getWeekStart(new Date()) } : null;
}

export type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; error: string };

/**
 * 화면에 필요한 데이터를 불러온다. load는 useCallback으로 고정한 함수여야 하고,
 * 아직 불러올 수 없으면(예: 오늘 날짜를 모를 때) null을 넘긴다.
 */
export function useLoad(load: (() => Promise<unknown>) | null): LoadState {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  useEffect(() => {
    if (!load) return;
    let cancelled = false;
    load().then(
      () => !cancelled && setState({ status: "ready" }),
      (error) => !cancelled && setState({ status: "error", error: errorMessage(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [load]);
  return state;
}
