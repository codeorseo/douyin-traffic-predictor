"use client";

import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, Minus, BarChart3, AlertTriangle } from "lucide-react";

type RetroItem = {
  id: string;
  title: string;
  hit: boolean;
  deviationPct: number | null;
  predictedCenter: number | null;
  actualLikes: number | null;
  predictedBucket: string | null;
  topicType: string | null;
  updatedAt: string | null;
};

type CategoryRate = {
  category: string;
  total: number;
  hits: number;
  hitRate: number;
};

type InsightsData = {
  sampleSize: number;
  recentHitRates: RetroItem[];
  categoryHitRates: CategoryRate[];
  trendDirection: "up" | "down" | "stable";
  overEstimateFactor: { count: number; topCategory: string | null } | null;
  underEstimateFactor: { count: number; topCategory: string | null } | null;
  overallHitRate: number;
};

export function TrendPanel() {
  const [data, setData] = useState<InsightsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch("/api/insights/account");
        if (res.ok) {
          const json = await res.json();
          if (!ignore) setData(json);
        }
      } catch {
        // ignore
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, []);

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="h-4 w-32 rounded bg-slate-200 animate-pulse" />
        <div className="mt-4 h-24 rounded bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (!data || data.sampleSize === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center">
        <BarChart3 className="mx-auto h-8 w-8 text-slate-400" />
        <p className="mt-2 text-sm text-slate-600">
          完成至少 1 次复盘后，这里会显示你的预测趋势分析。
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <h2 className="text-sm font-semibold text-ink">账号判断力趋势</h2>
        <TrendArrow direction={data.trendDirection} />
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-px border-b border-slate-200 bg-slate-200">
        <StatCard label="复盘样本" value={`${data.sampleSize} 条`} />
        <StatCard label="整体命中率" value={`${data.overallHitRate}%`} highlight />
        <StatCard
          label="判断力趋势"
          value={data.trendDirection === "up" ? "变准" : data.trendDirection === "down" ? "波动" : "持平"}
          trend={data.trendDirection}
        />
      </div>

      <div className="p-5 space-y-6">
        {/* Hit rate trend chart */}
        {data.recentHitRates.length >= 2 && (
          <section>
            <h3 className="mb-3 text-xs font-medium text-slate-500">最近预测命中情况</h3>
            <HitRateChart items={data.recentHitRates} />
          </section>
        )}

        {/* Category hit rates */}
        {data.categoryHitRates.length > 0 && (
          <section>
            <h3 className="mb-3 text-xs font-medium text-slate-500">按内容类型命中率</h3>
            <CategoryBars categories={data.categoryHitRates} />
          </section>
        )}

        {/* Over/Under estimate */}
        {(data.overEstimateFactor || data.underEstimateFactor) && (
          <section>
            <h3 className="mb-3 text-xs font-medium text-slate-500">偏差倾向</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {data.overEstimateFactor && (
                <BiasCard
                  type="over"
                  count={data.overEstimateFactor.count}
                  topCategory={data.overEstimateFactor.topCategory}
                />
              )}
              {data.underEstimateFactor && (
                <BiasCard
                  type="under"
                  count={data.underEstimateFactor.count}
                  topCategory={data.underEstimateFactor.topCategory}
                />
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/* ---- Sub components ---- */

function StatCard({ label, value, highlight, trend }: {
  label: string; value: string; highlight?: boolean; trend?: "up" | "down" | "stable";
}) {
  return (
    <div className="bg-white px-5 py-4 text-center">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${
        highlight ? "text-tide" : trend === "up" ? "text-emerald-600" : trend === "down" ? "text-clay" : "text-ink"
      }`}>
        {value}
      </div>
    </div>
  );
}

function TrendArrow({ direction }: { direction: "up" | "down" | "stable" }) {
  if (direction === "up") {
    return (
      <div className="flex items-center gap-1 text-xs font-medium text-emerald-600">
        <TrendingUp className="h-4 w-4" />
        变准
      </div>
    );
  }
  if (direction === "down") {
    return (
      <div className="flex items-center gap-1 text-xs font-medium text-clay">
        <TrendingDown className="h-4 w-4" />
        波动
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
      <Minus className="h-4 w-4" />
      持平
    </div>
  );
}

function HitRateChart({ items }: { items: RetroItem[] }) {
  const W = 400;
  const H = 80;
  const padX = 20;
  const padY = 16;
  const stepX = items.length > 1 ? (W - padX * 2) / (items.length - 1) : 0;

  // Points: y = 0 for miss, y = 1 for hit
  const points = items.map((item, i) => ({
    x: padX + i * stepX,
    y: item.hit ? padY : H - padY,
    hit: item.hit,
    title: item.title
  }));

  // Build path
  const pathD = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ");

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[300px] h-auto" style={{ maxHeight: 100 }}>
        {/* Background band for "hit" zone */}
        <rect x={0} y={0} width={W} height={H / 2} fill="#ecfdf5" rx={4} />
        <text x={4} y={12} fontSize={8} fill="#059669" fontWeight={500}>命中</text>
        <text x={4} y={H - 4} fontSize={8} fill="#b45309" fontWeight={500}>未命中</text>

        {/* Line */}
        <path d={pathD} fill="none" stroke="#94a3b8" strokeWidth={1.5} strokeLinejoin="round" />

        {/* Points */}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={5} fill={p.hit ? "#10b981" : "#f59e0b"} stroke="white" strokeWidth={2} />
            <title>{p.title}: {p.hit ? "命中" : "未命中"}</title>
          </g>
        ))}
      </svg>
    </div>
  );
}

function CategoryBars({ categories }: { categories: CategoryRate[] }) {
  return (
    <div className="space-y-2">
      {categories.map((cat) => (
        <div key={cat.category} className="grid grid-cols-[80px_1fr_48px] items-center gap-2 text-sm">
          <span className="truncate text-slate-700">{cat.category}</span>
          <div className="flex items-center gap-2">
            <div className="h-3 flex-1 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-tide"
                style={{ width: `${cat.hitRate}%` }}
              />
            </div>
          </div>
          <span className="text-right tabular-nums text-slate-600">
            {cat.hitRate}%
            <span className="ml-1 text-xs text-slate-400">({cat.total})</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function BiasCard({ type, count, topCategory }: {
  type: "over" | "under";
  count: number;
  topCategory: string | null;
}) {
  const isOver = type === "over";
  return (
    <div className={`flex items-start gap-3 rounded-md border p-3 ${
      isOver ? "border-amber-200 bg-amber-50" : "border-blue-200 bg-blue-50"
    }`}>
      <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${isOver ? "text-amber-600" : "text-blue-600"}`} />
      <div className="text-sm">
        <p className={isOver ? "text-amber-800" : "text-blue-800"}>
          容易<span className="font-medium">{isOver ? "高估" : "低估"}</span>点赞量
          <span className="ml-1 text-xs opacity-75">（{count} 次）</span>
        </p>
        {topCategory && (
          <p className={`mt-0.5 text-xs ${isOver ? "text-amber-600" : "text-blue-600"}`}>
            集中在「{topCategory}」类内容
          </p>
        )}
      </div>
    </div>
  );
}
