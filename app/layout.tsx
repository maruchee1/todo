import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: "할일 + 계획",
  description: "할 일, 주간 계획, 1년 목표를 하나로 연결해 관리합니다",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col md:flex-row">
        {/* 현재 경로를 읽는 컴포넌트는 Suspense 안에 둔다. */}
        <Suspense>
          <Sidebar />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense>
            <Header />
          </Suspense>
          <main className="w-full max-w-6xl flex-1 p-4 md:p-6">{children}</main>
        </div>
      </body>
    </html>
  );
}
