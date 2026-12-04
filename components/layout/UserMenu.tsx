"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Me = { username: string; avatarUrl: string };

/** 로그인한 GitHub 사용자와 로그아웃 버튼. */
export function UserMenu() {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    // 401이면 lib/client.ts가 로그인 화면으로 보낸다.
    api<Me>("/api/auth/me").then(setMe, () => {});
  }, []);

  if (!me) return null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      {me.avatarUrl && (
        <Image
          src={me.avatarUrl}
          alt=""
          width={32}
          height={32}
          className="rounded-full"
          unoptimized
        />
      )}
      <span className="truncate text-sm font-medium" data-testid="current-user">
        {me.username}
      </span>
      <form action="/auth/logout" method="post">
        <button type="submit" className="btn-text whitespace-nowrap">
          로그아웃
        </button>
      </form>
    </div>
  );
}
