"use client";

import { useState, useCallback } from "react";
import { Menu, Command } from "lucide-react";
import { Eye, ListChecks, Settings } from "lucide-react";
import { MobileNav } from "@/components/layout/mobile-nav";
import { CommandBar } from "@/components/ui/command-bar";

const mobileNavItems = [
  { href: "/contents", label: "内容池", icon: <ListChecks className="h-4 w-4" /> },
  { href: "/observations", label: "观察与评分规则", icon: <Eye className="h-4 w-4" /> },
  { href: "/settings", label: "设置", icon: <Settings className="h-4 w-4" /> }
];

export function AppShellClient() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleNewPrediction = useCallback(() => {
    // Trigger the prediction flow by clicking the header button
    // The PredictionFlow button is already in the header
    const btn = document.querySelector<HTMLButtonElement>("[data-prediction-trigger]");
    if (btn) btn.click();
  }, []);

  return (
    <>
      {/* Hamburger button — only visible on small screens */}
      <button
        className="rounded-md p-2 hover:bg-slate-100 lg:hidden"
        onClick={() => setMobileNavOpen(true)}
        aria-label="打开导航"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Command bar shortcut hint — visible on md+ */}
      <button
        className="hidden items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-50 md:inline-flex"
        onClick={() => {
          document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "k", metaKey: true })
          );
        }}
        aria-label="打开命令栏"
      >
        <Command className="h-3.5 w-3.5" />
        <span className="hidden lg:inline">搜索...</span>
        <kbd className="rounded border border-slate-200 bg-slate-50 px-1 text-[10px]">
          ⌘K
        </kbd>
      </button>

      {/* Mobile navigation drawer */}
      <MobileNav
        nav={mobileNavItems}
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />

      {/* Command bar */}
      <CommandBar onNewPrediction={handleNewPrediction} />
    </>
  );
}
