"use client";

import { usePathname } from "next/navigation";

const TITLES: [prefix: string, title: string][] = [
  ["/todos", "할 일"],
  ["/weekly", "주간 계획"],
  ["/goals", "1년 목표"],
  ["/login", "로그인"],
  ["/", "대시보드"],
];

export function PageTitle() {
  const pathname = usePathname();
  const title = TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1];
  return <h1 className="mb-3 text-[28px] leading-tight font-bold">{title}</h1>;
}
