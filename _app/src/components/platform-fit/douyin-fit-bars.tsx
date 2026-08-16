import type { DouyinPlatformFit } from "@/lib/domain/types";
import { douyinFeatureLabels, douyinFeatureOrder } from "@/lib/domain/douyin-platform-fit";
import { cn } from "@/lib/utils/cn";

export function DouyinFitBars({ fit }: { fit: DouyinPlatformFit }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">抖音匹配度</h2>
          <p className="mt-1 text-sm text-slate-600">
            代理特征评分，不代表平台内部算法权重，当前阶段不参与预测区间。
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">
          信心：{confidenceLabel(fit.confidence)}
        </span>
      </div>
      <div className="mt-5 space-y-4">
        {douyinFeatureOrder.map((key) => {
          const meta = douyinFeatureLabels[key];
          const value = fit.features[key];
          const isRisk = meta.direction === "risk";
          return (
            <div key={key} className={cn(fit.confidence === "low" && "opacity-70")}>
              <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-ink">{meta.label}</span>
                <span className={isRisk ? "text-clay" : "text-tide"}>{value}/10</span>
              </div>
              <div className={cn("h-2 rounded-full bg-slate-100", fit.confidence === "low" && "border border-dashed border-slate-300")}>
                <div
                  className={cn("h-full rounded-full", isRisk ? "bg-clay" : "bg-tide")}
                  style={{ width: `${value * 10}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-slate-500">{meta.description}</p>
            </div>
          );
        })}
      </div>
      <div className="mt-5 rounded-md bg-paper p-3 text-sm text-slate-700">{fit.summary}</div>
    </section>
  );
}

function confidenceLabel(value: DouyinPlatformFit["confidence"]) {
  return { low: "低", medium: "中", high: "高" }[value];
}
