import { NextResponse } from "next/server";
import { listContents } from "@/lib/server/cheat-file-adapter";
import { TOPIC_TYPE_LABELS } from "@/lib/domain/types";
import type { ContentTopicType } from "@/lib/domain/types";

export async function GET() {
  const contents = await listContents();
  const retroed = contents
    .filter((c) => c.status === "retro_done")
    .sort((a, b) => (a.updatedAt || "").localeCompare(b.updatedAt || ""));

  if (!retroed.length) {
    return NextResponse.json({
      sampleSize: 0,
      recentHitRates: [],
      categoryHitRates: [],
      trendDirection: "stable",
      overEstimateFactor: null,
      underEstimateFactor: null,
      overallHitRate: 0
    });
  }

  // --- Recent hit rate per item (for trend line) ---
  const recent = retroed.slice(-10);
  const recentHitRates = recent.map((c) => ({
    id: c.id,
    title: c.title,
    hit: c.bucketHit ?? false,
    deviationPct: c.deviationPct ?? null,
    predictedCenter: c.predictedCenter ?? null,
    actualLikes: c.actualLikes ?? null,
    predictedBucket: c.predictedBucket ?? null,
    topicType: c.contentTags?.topicType ?? null,
    updatedAt: c.updatedAt ?? null
  }));

  // --- Category hit rates ---
  const categoryMap: Record<string, { total: number; hits: number }> = {};
  for (const item of retroed) {
    const topicType = item.contentTags?.topicType;
    if (!topicType) continue;
    const label = TOPIC_TYPE_LABELS[topicType as ContentTopicType] || topicType;
    if (!categoryMap[label]) categoryMap[label] = { total: 0, hits: 0 };
    categoryMap[label].total += 1;
    if (item.bucketHit) categoryMap[label].hits += 1;
  }
  const categoryHitRates = Object.entries(categoryMap)
    .map(([category, { total, hits }]) => ({
      category,
      total,
      hits,
      hitRate: total > 0 ? Math.round((hits / total) * 100) : 0
    }))
    .sort((a, b) => b.total - a.total);

  // --- Trend direction (compare recent 3 vs previous 3) ---
  function hitRate(items: typeof retroed): number {
    if (!items.length) return 0;
    return items.filter((c) => c.bucketHit).length / items.length;
  }

  const last3 = retroed.slice(-3);
  const prev3 = retroed.slice(-6, -3);
  const lastRate = hitRate(last3);
  const prevRate = hitRate(prev3);
  const diff = lastRate - prevRate;
  const trendDirection: "up" | "down" | "stable" =
    prevRate > 0 ? (diff >= 0.15 ? "up" : diff <= -0.15 ? "down" : "stable") : lastRate > 0 ? "up" : "stable";

  // --- Over/Under estimate analysis ---
  // Count by direction based on deviation
  const overItems = retroed.filter((c) => c.deviationPct != null && c.deviationPct < -15);
  const underItems = retroed.filter((c) => c.deviationPct != null && c.deviationPct > 15);

  // Find most common topicType among over-estimated
  function topCategory(items: typeof retroed): string | null {
    const counts: Record<string, number> = {};
    for (const item of items) {
      const t = item.contentTags?.topicType;
      if (!t) continue;
      const label = TOPIC_TYPE_LABELS[t as ContentTopicType] || t;
      counts[label] = (counts[label] || 0) + 1;
    }
    let best: string | null = null;
    let bestCount = 0;
    for (const [label, count] of Object.entries(counts)) {
      if (count > bestCount) { best = label; bestCount = count; }
    }
    return best;
  }

  const overEstimateFactor = overItems.length >= 2
    ? { count: overItems.length, topCategory: topCategory(overItems) }
    : null;

  const underEstimateFactor = underItems.length >= 2
    ? { count: underItems.length, topCategory: topCategory(underItems) }
    : null;

  // --- Overall hit rate ---
  const overallHitRate = Math.round(hitRate(retroed) * 100);

  return NextResponse.json({
    sampleSize: retroed.length,
    recentHitRates,
    categoryHitRates,
    trendDirection,
    overEstimateFactor,
    underEstimateFactor,
    overallHitRate
  });
}
