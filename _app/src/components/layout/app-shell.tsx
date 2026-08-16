import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, ListChecks, Settings } from "lucide-react";
import { PredictionFlow } from "@/components/prediction/prediction-flow";
import { AppShellClient } from "@/components/layout/app-shell-client";

const nav = [
  { href: "/contents", label: "我的内容", icon: <ListChecks className="h-4 w-4" /> },
  { href: "/observations", label: "学习记录", icon: <BookOpen className="h-4 w-4" /> },
  { href: "/settings", label: "设置", icon: <Settings className="h-4 w-4" /> }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="flex h-16 items-center justify-between px-5">
          <div className="flex items-center gap-3">
            {/* Hamburger for mobile */}
            <AppShellClient />
            <Link href="/contents" className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-ink text-sm font-bold text-white">
                CoC
              </div>
              <div>
                <div className="font-semibold leading-tight">内容预判工作台</div>
                <div className="text-xs text-slate-500">抖音预测复盘</div>
              </div>
            </Link>
          </div>
          <Suspense fallback={null}>
            <PredictionFlow />
          </Suspense>
        </div>
      </header>
      <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-[220px_1fr] md:grid-cols-[60px_1fr]">
        {/* Desktop sidebar: visible at lg, icon-only at md, hidden at sm */}
        <aside className="hidden border-r border-slate-200 bg-white p-4 md:flex md:flex-col">
          <nav className="space-y-1">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 lg:justify-start md:justify-center"
                title={item.label}
              >
                {item.icon}
                <span className="hidden lg:inline">{item.label}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-8 hidden rounded-lg bg-paper p-3 text-xs text-slate-600 lg:block">
            每条内容从'预测'开始，到'复盘'结束。越复盘，判断越准。
          </div>
          <div className="mt-auto hidden pt-6 text-xs text-slate-400 lg:block">
            软件开发者：杨腾
          </div>
        </aside>
        <main className="min-w-0 p-4 md:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
