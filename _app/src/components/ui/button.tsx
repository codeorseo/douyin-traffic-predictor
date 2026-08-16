import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";
import { Spinner } from "@/components/ui/spinner";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
};

export function Button({
  className,
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const styles = {
    primary: "bg-ink text-white hover:bg-[#26333b] disabled:bg-slate-300",
    secondary: "border border-slate-300 bg-white text-ink hover:bg-slate-50 disabled:text-slate-400",
    ghost: "text-ink hover:bg-slate-100 disabled:text-slate-400",
    danger: "bg-clay text-white hover:bg-[#9f4d37] disabled:bg-slate-300"
  };
  const sizes = {
    sm: "h-8 gap-1.5 px-3 text-xs",
    md: "h-10 gap-2 px-4 text-sm"
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-md font-medium transition disabled:cursor-not-allowed",
        styles[variant],
        sizes[size],
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner size="sm" /> : null}
      {children}
    </button>
  );
}
