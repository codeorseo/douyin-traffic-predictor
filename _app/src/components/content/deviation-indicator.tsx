import { cn } from "@/lib/utils/cn";

export function DeviationIndicator({ value }: { value?: number }) {
  if (value == null) return <span className="text-slate-400">-</span>;
  const abs = Math.abs(value);
  const tone =
    abs <= 25
      ? "bg-emerald-100 text-emerald-800"
      : value > 0
        ? "bg-sky-100 text-sky-800"
        : "bg-red-100 text-red-800";
  return (
    <span className={cn("inline-flex min-w-16 justify-center rounded px-2 py-1 text-xs font-semibold", tone)}>
      {value > 0 ? "+" : ""}
      {value}%
    </span>
  );
}
