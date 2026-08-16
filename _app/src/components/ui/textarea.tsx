import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  error?: boolean;
};

export function Textarea({ className, error, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        "w-full rounded-md border p-3 text-sm outline-none transition",
        "placeholder:text-slate-400",
        "focus:ring-2 focus:ring-offset-1",
        error
          ? "border-danger focus:border-danger focus:ring-danger/20"
          : "border-slate-300 focus:border-tide focus:ring-tide/20",
        "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
        className
      )}
      {...props}
    />
  );
}
