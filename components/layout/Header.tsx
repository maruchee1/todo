"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserMenu } from "./UserMenu";

const NAV = [
  { href: "/", label: "대시보드" },
  { href: "/todos", label: "할 일" },
  { href: "/weekly", label: "주간 계획" },
  { href: "/goals", label: "1년 목표" },
];

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname.startsWith(href);

/**
 * 상단 내비게이션: 왼쪽 이름, 가운데 메뉴 탭, 오른쪽 계정.
 * 좁은 화면에서는 메뉴가 둘째 줄로 내려간다. 로그인 전에는 이름만 보여준다.
 */
export function Header() {
  const pathname = usePathname();
  const signedIn = pathname !== "/login";
  return (
    <header className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-hairline bg-white px-4 md:h-20 md:grid-cols-[1fr_auto_1fr] md:px-10">
      <Link href="/" className="py-4 text-xl font-bold whitespace-nowrap text-primary">
        할일 + 계획
      </Link>
      {signedIn && (
        <>
          <nav
            aria-label="주 메뉴"
            className="order-last col-span-2 flex gap-6 overflow-x-auto md:order-none md:col-span-1 md:self-stretch"
          >
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className={`flex items-center border-b-2 py-3 text-base font-semibold whitespace-nowrap ${
                  isActive(pathname, item.href)
                    ? "border-ink text-ink"
                    : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex min-w-0 justify-end">
            <UserMenu />
          </div>
        </>
      )}
    </header>
  );
}
