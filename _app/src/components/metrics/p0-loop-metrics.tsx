import type { ContentItem, P0Metrics } from "@/lib/domain/types";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils/cn";

function percent(value?: number) {
  return value == null ? "-" : `${Math.round(value)}%`;
}

function computeMetrics(contents: ContentItem[]): P0Metrics {
  const total = contents.length;
  if (total < 3) return { total };
  const predicted = contents.filter((item) => item.predictionPath).length;
  const publishedBase = contents.filter((item) => item.predictionPath);
  const published = contents.filter((item) => item.publishUrl).length;
  const retroBase = contents.filter((item) => item.publishUrl);
  const retros = contents.filter((item) => item.retroPath).length;
  const hitRows = contents.filter((item) => item.bucketHit != null);
  const biasRows = contents.filter((item) => item.deviationPct != null);

  return {
    total,
    predictionCompletionRate: (predicted / total) * 100,
    publishRegistrationRate: publishedBase.length ? (published / publishedBase.length) * 100 : undefined,
    retroCompletionRate: retroBase.length ? (retros / retroBase.length) * 100 : undefined,
    bucketHitRate: hitRows.length
      ? (hitRows.filter((item) => item.bucketHit).length / hitRows.length) * 100
      : undefined,
    centerBias: biasRows.length
      ? biasRows.reduce((sum, item) => sum + (item.deviationPct || 0), 0) / biasRows.length
      : undefined
  };
}

type Trend = "up" | "down" | "flat";

function getTrend(key: string, value?: number): Trend {
  if (value == null) return "flat";
  switch (key) {
    case "bucketHitRate":
      return value >= 50 ? "up" : value < 30 ? "down" : "flat";
    case "centerBias":
      return Math.abs(value) < 10 ? "up" : Math.abs(value) > 25 ? "down" : "flat";
    default:
      return value >= 70 ? "up" : value < 50 ? "down" : "flat";
  }
}

const trendIcons = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus
};

const trendColors = {
  up: "text-success",
  down: "text-danger",
  flat: "text-slate-400"
};

const barColors = {
  up: "border-t-success",
  down: "border-t-danger",
  flat: "border-t-warning"
};

export function P0LoopMetrics({ contents }: { contents: ContentItem[] }) {
  const metrics = computeMetrics(contents);
  if (metrics.total < 3) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-600">
        样本少于 3 条，先不展示命中率，避免分母太小造成误判。
      </div>
    );
  }

  const items: Array<{ key: string; label: string; value: string; helper: string; trend: Trend }> = [
    {
      key: "predictionCompletionRate",
      label: "预测完成",
      value: percent(metrics.predictionCompletionRate),
      helper: "已完成预测的内容比例",
      trend: getTrend("predictionCompletionRate", metrics.predictionCompletionRate)
    },
    {
      key: "publishRegistrationRate",
      label: "发布登记",
      value: percent(metrics.publishRegistrationRate),
      helper: "已预测内容中完成发布登记的比例",
      trend: getTrend("publishRegistrationRate", metrics.publishRegistrationRate)
    },
    {
      key: "retroCompletionRate",
      label: "复盘完成",
      value: percent(metrics.retroCompletionRate),
      helper: "已发布内容中完成复盘的比例",
      trend: getTrend("retroCompletionRate", metrics.retroCompletionRate)
    },
    {
      key: "bucketHitRate",
      label: "区间命中",
      value: percent(metrics.bucketHitRate),
      helper: "预测区间命中率",
      trend: getTrend("bucketHitRate", metrics.bucketHitRate)
    },
    {
      key: "centerBias",
      label: "中枢偏差",
      value: metrics.centerBias == null ? "-" : `${metrics.centerBias > 0 ? "+" : ""}${Math.round(metrics.centerBias)}%`,
      helper: "平均中枢偏差",
      trend: getTrend("centerBias", metrics.centerBias)
    }
  ];

  return (
    <div className="grid gap-3 md:grid-cols-5">
      {items.map((item) => {
        const Icon = trendIcons[item.trend];
        return (
          <div
            key={item.key}
            className={cn(
              "rounded-lg border border-slate-200 border-t-2 bg-white p-4 shadow-sm",
              barColors[item.trend]
            )}
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-slate-500">{item.label}</div>
              <Icon className={cn("h-3.5 w-3.5", trendColors[item.trend])} />
            </div>
            <div className="mt-2 text-2xl font-semibold text-ink tabular-nums">{item.value}</div>
            <div className="mt-1 text-xs text-slate-500">{item.helper}</div>
          </div>
        );
      })}
    </div>
  );
}
