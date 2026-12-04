import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "@/components/layout/Header";
import { PageTitle } from "@/components/layout/PageTitle";
import "./globals.css";

export const metadata: Metadata = {
  title: "할일 + 계획",
  description: "할 일, 주간 계획, 1년 목표를 하나로 연결해 관리합니다",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        {/* 현재 경로를 읽는 컴포넌트는 Suspense 안에 둔다. */}
        <Suspense>
          <Header />
        </Suspense>
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-10">
          <Suspense>
            <PageTitle />
          </Suspense>
          {children}
        </main>
      </body>
    </html>
  );
}
