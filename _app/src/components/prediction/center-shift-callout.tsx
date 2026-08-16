import { ArrowDown, ArrowUp, Equal } from "lucide-react";
import type { CalibrationApplied } from "@/lib/domain/types";

/**
 * Surfaces the historical-bias center shift to the user, openly.
 *
 * Rule: don't silently move predictions. If we shifted, show before → after,
 * the median deviation that drove it, and the sample size behind it.
 */
export function CenterShiftCallout({
  shift,
  sampleSize,
  medianDeviationPct,
}: {
  shift: NonNullable<CalibrationApplied["centerShift"]>;
  sampleSize: number;
  medianDeviationPct: number;
}) {
  const direction = shift.after > shift.before ? "up" : shift.after < shift.before ? "down" : "flat";
  const Icon = direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : Equal;
  const tone =
    direction === "up"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : direction === "down"
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : "border-slate-200 bg-slate-50 text-slate-900";
  const biasLabel =
    medianDeviationPct > 0 ? "系统性高估" : medianDeviationPct < 0 ? "系统性低估" : "无明显偏差";

  return (
    <div className={`mt-3 rounded-md border p-3 ${tone}`}>
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="text-sm leading-relaxed">
          <p className="font-medium">
            历史偏差矫正：中枢从 {shift.before.toLocaleString("zh-CN")} 点赞{" "}
            <span className="text-xs">（{shift.bucketBefore}）</span>{" "}
            平移到 {shift.after.toLocaleString("zh-CN")} 点赞{" "}
            <span className="text-xs">（{shift.bucketAfter}）</span>
          </p>
          <p className="mt-1 text-xs opacity-80">
            依据：过去 {sampleSize} 条复盘的偏差中位数为{" "}
            {medianDeviationPct > 0 ? "+" : ""}
            {medianDeviationPct.toFixed(0)}%（{biasLabel}）。中位数对单条离群值免疫，比均值更稳。
          </p>
        </div>
      </div>
    </div>
  );
}
