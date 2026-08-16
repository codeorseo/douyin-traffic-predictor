import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  error?: boolean;
};

export function Select({ className, error, children, ...props }: SelectProps) {
  return (
    <select
      className={cn(
        "h-11 w-full appearance-none rounded-md border bg-white px-3 text-sm outline-none transition",
        "focus:ring-2 focus:ring-offset-1",
        error
          ? "border-danger focus:border-danger focus:ring-danger/20"
          : "border-slate-300 focus:border-tide focus:ring-tide/20",
        "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}
