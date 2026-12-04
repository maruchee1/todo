"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "대시보드" },
  { href: "/todos", label: "할 일" },
  { href: "/weekly", label: "주간 계획" },
  { href: "/goals", label: "1년 목표" },
];

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);

/** 넓은 화면에서는 왼쪽 사이드바, 좁은 화면에서는 위쪽 가로 메뉴. */
export function Sidebar() {
  const pathname = usePathname();
  // 로그인 전에는 메뉴를 보여주지 않는다.
  if (pathname === "/login") return null;
  return (
    <aside className="shrink-0 border-b border-slate-200 bg-white md:w-52 md:border-r md:border-b-0">
      <p className="hidden px-4 pt-5 pb-3 font-semibold md:block">할일 + 계획</p>
      <nav aria-label="주 메뉴" className="flex gap-1 overflow-x-auto p-2 md:flex-col">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(pathname, item.href) ? "page" : undefined}
            className={`rounded-md px-3 py-2 text-sm whitespace-nowrap ${
              isActive(pathname, item.href)
                ? "bg-indigo-50 font-medium text-indigo-700"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
