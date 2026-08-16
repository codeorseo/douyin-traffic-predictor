/**
 * 复盘即时反馈分析
 *
 * 在每次复盘确认后调用，基于历史复盘数据生成学习总结。
 */

import type { ContentItem, ContentTopicType } from "@/lib/domain/types";
import { TOPIC_TYPE_LABELS } from "@/lib/domain/types";

export type RetroFeedback = {
  /** 本次复盘结果 */
  currentHit: boolean;
  currentDeviationPct: number | null;
  currentPredictedBucket: string | undefined;
  currentActualLikes: number | undefined;

  /** 最近 N 条命中率（含本次） */
  recentHitRate: number;
  /** 前 N 条命中率 */
  previousHitRate: number;
  /** 趋势方向 */
  trendDirection: "up" | "down" | "stable";
  /** 最近命中率最高的内容类型（标签） */
  bestCategory: string | null;
  /** 最近偏差最大的方向（高估/低估） */
  weakDirection: "overestimated" | "underestimated" | null;
  /** 综合样本数 */
  sampleSize: number;
};

const WINDOW = 3;

/**
 * 计算复盘即时反馈
 *
 * @param contents - 所有内容条目（含刚确认的复盘）
 * @param justConfirmedId - 本次刚确认复盘的内容 ID
 */
export function computeRetroFeedback(
  contents: ContentItem[],
  justConfirmedId: string
): RetroFeedback {
  // 只取已复盘的内容，按 updatedAt 降序（最新在前）
  const retroed = contents
    .filter((c) => c.status === "retro_done")
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));

  const current = retroed.find((c) => c.id === justConfirmedId);
  const others = retroed.filter((c) => c.id !== justConfirmedId);

  // Recent N (including current)
  const recent = [current, ...others].filter(Boolean).slice(0, WINDOW) as ContentItem[];
  const previous = others.slice(WINDOW - 1, WINDOW * 2 - 1);

  function hitRate(items: ContentItem[]): number {
    if (!items.length) return 0;
    const hits = items.filter((c) => c.bucketHit === true).length;
    return Math.round((hits / items.length) * 100);
  }

  const recentRate = hitRate(recent);
  const previousRate = hitRate(previous);

  let trendDirection: "up" | "down" | "stable" = "stable";
  if (previousRate > 0) {
    const diff = recentRate - previousRate;
    if (diff >= 15) trendDirection = "up";
    else if (diff <= -15) trendDirection = "down";
  } else if (recentRate > 0) {
    trendDirection = "up";
  }

  // Best category by topicType
  const categoryHits: Record<string, { hits: number; total: number }> = {};
  for (const item of retroed) {
    const topicType = item.contentTags?.topicType;
    if (!topicType) continue;
    const label = TOPIC_TYPE_LABELS[topicType as ContentTopicType] || topicType;
    categoryHits[label] = categoryHits[label] || { hits: 0, total: 0 };
    categoryHits[label].total += 1;
    if (item.bucketHit) categoryHits[label].hits += 1;
  }

  let bestCategory: string | null = null;
  let bestRate = -1;
  for (const [label, { hits, total }] of Object.entries(categoryHits)) {
    if (total < 1) continue;
    const rate = hits / total;
    if (rate > bestRate) {
      bestRate = rate;
      bestCategory = label;
    }
  }

  // Weak direction: most common non-hit direction in recent items
  const overCount = retroed
    .slice(0, WINDOW * 2)
    .filter((c) => c.deviationPct != null && c.deviationPct < -15).length;
  const underCount = retroed
    .slice(0, WINDOW * 2)
    .filter((c) => c.deviationPct != null && c.deviationPct > 15).length;

  let weakDirection: "overestimated" | "underestimated" | null = null;
  if (overCount > underCount && overCount >= 2) weakDirection = "overestimated";
  else if (underCount > overCount && underCount >= 2) weakDirection = "underestimated";

  return {
    currentHit: current?.bucketHit ?? false,
    currentDeviationPct: current?.deviationPct ?? null,
    currentPredictedBucket: current?.predictedBucket,
    currentActualLikes: current?.actualLikes,

    recentHitRate: recentRate,
    previousHitRate: previousRate,
    trendDirection,
    bestCategory,
    weakDirection,
    sampleSize: retroed.length,
  };
}
