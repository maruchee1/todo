"use client";

import { usePathname } from "next/navigation";
import { UserMenu } from "./UserMenu";

const TITLES: [prefix: string, title: string][] = [
  ["/todos", "할 일"],
  ["/weekly", "주간 계획"],
  ["/goals", "1년 목표"],
  ["/login", "로그인"],
  ["/", "대시보드"],
];

export function Header() {
  const pathname = usePathname();
  const title = TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1];
  return (
    <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 md:px-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      {pathname !== "/login" && <UserMenu />}
    </header>
  );
}
