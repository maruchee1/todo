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
    <div className="flex items-center gap-2">
      {me.avatarUrl && (
        <Image
          src={me.avatarUrl}
          alt=""
          width={28}
          height={28}
          className="rounded-full"
          unoptimized
        />
      )}
      <span className="text-sm text-slate-700" data-testid="current-user">
        {me.username}
      </span>
      <form action="/auth/logout" method="post">
        <button
          type="submit"
          className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
        >
          로그아웃
        </button>
      </form>
    </div>
  );
}
