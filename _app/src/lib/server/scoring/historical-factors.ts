import type { FactorEvaluation } from "@/lib/domain/scoring-factors";
import { FACTOR_META } from "@/lib/domain/scoring-factors";
import { listContents } from "../cheat-file-adapter";
import { DEFAULT_PROJECT_ROOT } from "../config";

function clamp(value: number, min = 1, max = 10) {
  return Math.max(min, Math.min(max, Math.round(value * 10) / 10));
}

function includesAny(text: string, words: string[]) {
  return words.some((w) => text.includes(w));
}

/**
 * Infer a rough content category from the script text.
 * Returns one of: tutorial | opinion | review | vlog | general
 */
function inferCategory(scriptText: string): string {
  const text = scriptText.toLowerCase();
  if (includesAny(text, ["教程", "步骤", "方法", "怎么", "如何", "技巧", "攻略"])) return "tutorial";
  if (includesAny(text, ["我觉得", "观点", "看法", "我认为", "个人觉得"])) return "opinion";
  if (includesAny(text, ["测评", "评测", "开箱", "体验", "实测"])) return "review";
  if (includesAny(text, ["日常", "vlog", "记录", "一天", "生活"])) return "vlog";
  return "general";
}

/**
 * Layer 3 – Historical baseline factors.
 *
 * Requires at least 3 completed retros to produce meaningful scores.
 * Falls back to degraded mode (score=5, confidence=0.3) when data is sparse.
 */
export async function evaluateHistoricalFactors(
  scriptText: string,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<FactorEvaluation[]> {
  const contents = await listContents(rootPath);
  const retroed = contents.filter((c) => c.status === "retro_done");
  const sampleSize = retroed.length;

  if (sampleSize < 3) {
    // Degraded: not enough historical data
    return [
      degradedFactor("category_baseline", `历史复盘仅 ${sampleSize} 条（需 ≥3）`),
      degradedFactor("account_momentum", `历史复盘仅 ${sampleSize} 条（需 ≥3）`),
    ];
  }

  // ---- category_baseline ----------------------------------------------------
  const category = inferCategory(scriptText);
  const categoryKeywords: Record<string, string[]> = {
    tutorial: ["教程", "步骤", "方法", "技巧", "如何", "怎么"],
    opinion: ["观点", "我觉得", "看法", "我认为"],
    review: ["测评", "开箱", "体验", "评测"],
    vlog: ["日常", "vlog", "记录"],
    general: [],
  };

  // Find retroed contents that match the same category
  const sameCat = retroed.filter((c) => {
    const title = (c.title || "").toLowerCase();
    return categoryKeywords[category]?.some((kw) => title.includes(kw)) ?? false;
  });

  let categoryScore = 5.0; // neutral default
  if (sameCat.length >= 2) {
    const avgDeviation =
      sameCat.reduce((sum, c) => sum + (c.deviationPct ?? 0), 0) / sameCat.length;
    // If historical content over-performed (negative deviation = under-estimated),
    // boost the score. If under-performed, reduce.
    // avgDeviation > 0 means we over-estimated → lower confidence in high scores
    categoryScore = clamp(5.5 - avgDeviation / 20);
  } else {
    // Fall back to overall average
    const overallDev =
      retroed.reduce((sum, c) => sum + (c.deviationPct ?? 0), 0) / sampleSize;
    categoryScore = clamp(5.5 - overallDev / 20);
  }

  // ---- account_momentum -----------------------------------------------------
  // Look at the last 5 retroed items sorted by updatedAt (or createdAt)
  const sorted = [...retroed].sort((a, b) => {
    const aDate = a.updatedAt || a.createdAt || "";
    const bDate = b.updatedAt || b.createdAt || "";
    return bDate.localeCompare(aDate);
  });
  const recent = sorted.slice(0, 5);
  const recentDevs = recent.map((c) => c.deviationPct ?? 0);
  const avgRecentDev = recentDevs.length > 0 ? recentDevs.reduce((s, d) => s + d, 0) / recentDevs.length : 0;

  // Check for streak: 3+ consecutive underestimates = momentum up
  let underStreak = 0;
  let overStreak = 0;
  for (const d of recentDevs) {
    if (d < -5) underStreak++;
    else break;
  }
  for (const d of recentDevs) {
    if (d > 5) overStreak++;
    else break;
  }

  let momentumScore = 5.0;
  if (underStreak >= 3) {
    momentumScore = clamp(7 + (underStreak - 3)); // 7-10: account rising
  } else if (overStreak >= 3) {
    momentumScore = clamp(3 - (overStreak - 3)); // 1-3: account declining
  } else {
    momentumScore = clamp(5.5 - avgRecentDev / 15);
  }

  return [
    {
      key: "category_baseline",
      source: "historical",
      score: categoryScore,
      confidence: sameCat.length >= 3 ? 0.8 : 0.5,
      weight: FACTOR_META.category_baseline.defaultWeight,
      enabled: true,
      rationale: `分类「${category}」，同类样本 ${sameCat.length} 条，基准分 ${(categoryScore).toFixed(1)}`,
      evidence: sameCat.slice(0, 3).map((c) => `${c.title}: 偏差 ${c.deviationPct?.toFixed(0) ?? "?"}%`),
      degraded: false,
    },
    {
      key: "account_momentum",
      source: "historical",
      score: momentumScore,
      confidence: recent.length >= 5 ? 0.8 : 0.6,
      weight: FACTOR_META.account_momentum.defaultWeight,
      enabled: true,
      rationale:
        underStreak >= 3
          ? `连续 ${underStreak} 条低估 → 账号上升期`
          : overStreak >= 3
            ? `连续 ${overStreak} 条高估 → 账号下行期`
            : `近期偏差均值 ${avgRecentDev.toFixed(1)}%，趋势平稳`,
      evidence: recent.slice(0, 3).map((c) => `${c.title}: ${c.deviationPct?.toFixed(0) ?? "?"}%`),
      degraded: false,
    },
  ];
}

function degradedFactor(
  key: "category_baseline" | "account_momentum",
  rationale: string
): FactorEvaluation {
  return {
    key,
    source: "historical",
    score: 5.0,
    confidence: 0.3,
    weight: FACTOR_META[key].defaultWeight,
    enabled: true,
    rationale,
    evidence: [],
    degraded: true,
  };
}
