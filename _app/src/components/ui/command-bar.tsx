"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ListChecks,
  Eye,
  Settings,
  Plus,
  Search,
  CornerDownLeft
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Command = {
  id: string;
  label: string;
  icon: React.ReactNode;
  action: () => void;
  keywords?: string[];
};

export function CommandBar({
  onNewPrediction
}: {
  onNewPrediction: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands: Command[] = [
    {
      id: "contents",
      label: "内容池",
      icon: <ListChecks className="h-4 w-4" />,
      keywords: ["内容", "列表", "池"],
      action: () => router.push("/contents")
    },
    {
      id: "observations",
      label: "观察与评分规则",
      icon: <Eye className="h-4 w-4" />,
      keywords: ["观察", "评分", "规则"],
      action: () => router.push("/observations")
    },
    {
      id: "settings",
      label: "设置",
      icon: <Settings className="h-4 w-4" />,
      keywords: ["设置", "配置"],
      action: () => router.push("/settings")
    },
    {
      id: "new-prediction",
      label: "新建预测",
      icon: <Plus className="h-4 w-4" />,
      keywords: ["新建", "预测", "创建"],
      action: onNewPrediction
    }
  ];

  const filtered = query
    ? commands.filter(
        (cmd) =>
          cmd.label.toLowerCase().includes(query.toLowerCase()) ||
          cmd.keywords?.some((kw) => kw.includes(query.toLowerCase()))
      )
    : commands;

  const execute = useCallback(
    (index: number) => {
      const cmd = filtered[index];
      if (!cmd) return;
      cmd.action();
      setOpen(false);
      setQuery("");
      setActiveIndex(0);
    },
    [filtered]
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery("");
        setActiveIndex(0);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      // Small delay to ensure DOM is ready
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10001] flex items-start justify-center bg-ink/40 p-4 pt-[20vh] backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white shadow-lg animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
            placeholder="搜索页面或操作..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => Math.min(prev + 1, filtered.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) => Math.max(prev - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                execute(activeIndex);
              } else if (e.key === "Escape") {
                setOpen(false);
                setQuery("");
              }
            }}
          />
          <kbd className="hidden rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-500 sm:inline">
            ESC
          </kbd>
        </div>

        {/* Command list */}
        <div className="max-h-64 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              没有匹配的结果
            </div>
          ) : (
            filtered.map((cmd, index) => (
              <button
                key={cmd.id}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition",
                  index === activeIndex
                    ? "bg-slate-100 text-ink"
                    : "text-slate-700 hover:bg-slate-50"
                )}
                onClick={() => execute(index)}
                onMouseEnter={() => setActiveIndex(index)}
              >
                {cmd.icon}
                <span className="flex-1 text-left">{cmd.label}</span>
                {index === activeIndex ? (
                  <CornerDownLeft className="h-3.5 w-3.5 text-slate-400" />
                ) : null}
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-4 border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
          <span>
            <kbd className="rounded border border-slate-200 px-1">↑↓</kbd> 导航
          </span>
          <span>
            <kbd className="rounded border border-slate-200 px-1">↵</kbd> 选择
          </span>
          <span>
            <kbd className="rounded border border-slate-200 px-1">⌘K</kbd> 关闭
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
