"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
};

export function MobileNav({
  nav,
  open,
  onClose
}: {
  nav: NavItem[];
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Close on route change
  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-ink/40 animate-fade-in"
        onClick={onClose}
      />
      {/* Drawer */}
      <div className="fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-lg animate-slide-in-right">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <span className="font-semibold text-ink">导航</span>
          <button
            className="rounded-md p-2 hover:bg-slate-100"
            onClick={onClose}
            aria-label="关闭导航"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="space-y-1 p-4">
          {nav.map((item) => {
            const active = pathname === item.href || pathname?.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-slate-100 text-ink"
                    : "text-slate-700 hover:bg-slate-50"
                )}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mx-4 mt-4 rounded-lg bg-paper p-3 text-xs text-slate-600">
          P0 固定抖音单平台，自动抓数和多平台会在闭环验证后再做。
        </div>
      </div>
    </>
  );
}
