import type { Confidence, ExtraInputs, PredictionDraft } from "@/lib/domain/types";
import type { FactorConfig } from "@/lib/domain/scoring-factors";
import { ALL_FACTOR_KEYS } from "@/lib/domain/scoring-factors";
import { sha256, shortHash } from "./hash";
import { slugifyTitle, titleFromMarkdown } from "./slug";
import { evaluateDouyinPlatformFit } from "./platform-fit/douyin-evaluate";
import { evaluateHeuristicFactors } from "./scoring/heuristic-factors";
import { evaluateKnowledgeFactors } from "./scoring/knowledge-factors";
import { evaluateHistoricalFactors } from "./scoring/historical-factors";
import { evaluateLLMFactors } from "./scoring/llm-factors";
import { fuseFactors, mapToLegacyScores } from "./scoring/fusion-engine";
import type { FactorEvaluation } from "@/lib/domain/scoring-factors";
import { readLLMConfig } from "./llm-config-store";

// 预测/复盘的主指标是「点赞数」——抖音公域页面可见，是播放量最稳定的代理。
//
// 档位对齐抖音「流量池阶梯」：平台按播放量分级流量池，视频靠互动率决定能否
// 进入下一级。这里按公开经验将每级流量池的播放天花板折算成点赞门槛（赞播比
// 取常见区间），于是每个档位边界 ≈ 「突破了第 N 级流量池」。
// 这些是默认值，攒够样本后应按账号自己的历史点赞分布再校准。
const bucketCenters: Array<{ bucket: string; center: number; min: number; max: number }> = [
  { bucket: "<100", center: 50, min: 0, max: 99 },        // 未出初始池
  { bucket: "100-1k", center: 400, min: 100, max: 999 },  // 出初始池
  { bucket: "1k-5k", center: 2500, min: 1000, max: 4999 }, // 进中级池
  { bucket: "5k-2w", center: 10000, min: 5000, max: 19999 }, // 进高位池
  { bucket: "2w-10w", center: 45000, min: 20000, max: 99999 }, // 高位池
  { bucket: ">10w", center: 200000, min: 100000, max: Number.POSITIVE_INFINITY } // 头部
];

/** Legacy heuristic-only scorer (sync, used for backward compat). */
function scoreByText(scriptText: string) {
  const fit = evaluateDouyinPlatformFit(scriptText);
  const hook = fit.features.hook_3s;
  const structure = Math.max(1, Math.min(10, 11 - fit.features.completion_risk + fit.features.replay_value / 3));
  const execution = Math.max(
    1,
    Math.min(10, (fit.features.comment_trigger + fit.features.share_identity + fit.features.breakout_potential) / 3)
  );
  const composite = Number(((hook * 0.35 + structure * 0.3 + execution * 0.35)).toFixed(1));
  return {
    fit,
    scores: {
      hook: Number(hook.toFixed(1)),
      structure: Number(structure.toFixed(1)),
      execution: Number(execution.toFixed(1)),
      composite
    }
  };
}

export function bucketForComposite(composite: number) {
  if (composite >= 8.6) return bucketCenters[4];
  if (composite >= 7.1) return bucketCenters[3];
  if (composite >= 6.1) return bucketCenters[2];
  if (composite >= 4.8) return bucketCenters[1];
  return bucketCenters[0];
}

function confidenceFor(scriptText: string, composite: number): Confidence {
  const length = scriptText.replace(/\s/g, "").length;
  if (length < 80 || composite < 4.8) return "low";
  if (length > 180 && composite >= 6.1) return "medium";
  return "medium";
}

export function distributionForBucket(activeBucket: string) {
  const base: Record<string, number> = {
    "<100": 14,
    "100-1k": 26,
    "1k-5k": 24,
    "5k-2w": 18,
    "2w-10w": 12,
    ">10w": 6
  };
  const keys = Object.keys(base);
  for (const key of keys) {
    if (key === activeBucket) base[key] += 8;
    else base[key] = Math.max(3, base[key] - 2);
  }
  const total = Object.values(base).reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(keys.map((key) => [key, Math.round((base[key] / total) * 100)]));
}

function rationalesFor(
  scores: { hook: number; structure: number; execution: number; composite: number },
  selected: { bucket: string; center: number }
) {
  return [
    `综合分 ${scores.composite}/10，对应当前分档里的「${selected.bucket}」区间。`,
    `开头吸引力 ${scores.hook}/10：主要判断前三秒是否有冲突、收益或直接点名用户。`,
    `内容结构 ${scores.structure}/10：结合完播风险和复看价值，估计用户是否愿意看完。`,
    `互动扩散 ${scores.execution}/10：结合评论触发、转发理由和陌生人理解成本。`,
    `中枢 ${selected.center.toLocaleString("zh-CN")} 点赞是该区间的保守参考值，复盘时重点看偏差方向。`
  ];
}

export function bucketForLikes(likes: number) {
  return bucketCenters.find((entry) => likes >= entry.min && likes <= entry.max)?.bucket || ">10w";
}

export function bucketContains(bucket: string, likes: number) {
  const entry = bucketCenters.find((item) => item.bucket === bucket);
  return entry ? likes >= entry.min && likes <= entry.max : undefined;
}

/**
 * Sync prediction draft using only heuristic + knowledge factors.
 * Used for backward compatibility (tests, file adapter sync paths).
 */
export function generatePredictionDraft(scriptText: string): PredictionDraft {
  const title = titleFromMarkdown(scriptText, "未命名抖音脚本");
  const contentId = slugifyTitle(title, scriptText);
  const { fit, scores } = scoreByText(scriptText);
  const selected = bucketForComposite(scores.composite);
  const hash = sha256(scriptText);

  return {
    id: `draft-${shortHash(`${contentId}:${hash}`)}`,
    contentId,
    title,
    platform: "douyin",
    scriptText,
    scriptHash: hash,
    scores,
    predictedBucket: selected.bucket,
    predictedCenter: selected.center,
    probabilityDistribution: distributionForBucket(selected.bucket),
    anchors: [
      {
        title: "同类工具/方法内容",
        composite: Math.max(4, Number((scores.composite - 0.4).toFixed(1))),
        actualBucket: selected.bucket,
        note: "本地锚点，用于提醒复盘时对照。"
      }
    ],
    confidence: confidenceFor(scriptText, scores.composite),
    platformFit: fit,
    notes: [
      "当前是 P0 降级模式：未调用真实预测模型，结果基于本地启发式规则。",
      "确认锁定前不会写入预测文件。"
    ],
    rationales: rationalesFor(scores, selected),
    counterfactuals: [
      "如果前三秒没有直接抛出冲突或收益，点赞中枢可能下移一个区间。",
      "如果评论区出现强争议或大量 @ 朋友，实际表现可能上探当前区间上沿。"
    ],
    calibrationHypothesis:
      "本条预测主要押注开头钩子和实用价值；复盘时重点检查评论触发与完播风险。",
    immutableConfirmed: false,
    modelMode: "p0_mock"
  };
}

/**
 * Quality grade from composite score.
 */
export function qualityGrade(composite: number): string {
  if (composite >= 8.0) return "A";
  if (composite >= 6.5) return "B";
  if (composite >= 5.0) return "C";
  return "D";
}

/**
 * Async multi-factor prediction draft.
 * Orchestrates all 4 factor layers (heuristic, knowledge, LLM, historical),
 * fuses them, and produces a richer PredictionDraft with factorScores.
 */
export async function generateMultiFactorDraft(
  scriptText: string,
  factorConfig?: FactorConfig[],
  extraInputs?: ExtraInputs
): Promise<PredictionDraft> {
  const title = extraInputs?.title?.trim() || titleFromMarkdown(scriptText, "未命名抖音脚本");
  const contentId = slugifyTitle(title, scriptText);
  const hash = sha256(scriptText);

  // Layer 1 & 4 are synchronous (heuristic + knowledge)
  const heuristicEvals: FactorEvaluation[] = evaluateHeuristicFactors(scriptText, { title: extraInputs?.title });
  const knowledgeEvals: FactorEvaluation[] = evaluateKnowledgeFactors(scriptText, { hashtags: extraInputs?.hashtags });

  // Read persisted LLM config for UI-configured API settings
  const llmConfig = await readLLMConfig();

  // Layer 2 & 3 are async (LLM + historical)
  const [llmResult, histEvals] = await Promise.all([
    evaluateLLMFactors(scriptText, { llmConfig }),
    evaluateHistoricalFactors(scriptText),
  ]);

  // Merge all evaluations
  const allEvals: FactorEvaluation[] = [
    ...heuristicEvals,
    ...llmResult.factors,
    ...histEvals,
    ...knowledgeEvals,
  ];

  // Fuse
  const multiFactor = fuseFactors(allEvals, factorConfig);
  const legacyScores = mapToLegacyScores(multiFactor);

  const selected = bucketForComposite(multiFactor.composite);
  const fit = evaluateDouyinPlatformFit(scriptText);

  const hasDegraded = multiFactor.degradedFactors.length > 0;
  const modelMode: PredictionDraft["modelMode"] = hasDegraded
    ? "multi_factor_degraded"
    : "multi_factor";

  const notes: string[] = [];
  if (llmResult.available) {
    notes.push(`LLM 深度分析已启用（模型: ${llmResult.modelId}），${multiFactor.activeFactorCount}/${ALL_FACTOR_KEYS.length} 因子参与评分。`);
  } else {
    notes.push("LLM 不可用，情感弧线/话题热度/受众匹配/内容原创 4 项因子降级为默认值。");
  }
  if (multiFactor.degradedFactors.length > 0) {
    const degradedLabels = multiFactor.degradedFactors
      .map((k) => {
        const f = allEvals.find((e) => e.key === k);
        return f?.rationale || k;
      });
    notes.push(`降级因子: ${degradedLabels.join("、")}`);
  }
  notes.push("确认锁定前不会写入预测文件。");

  return {
    id: `draft-${shortHash(`${contentId}:${hash}`)}`,
    contentId,
    title,
    platform: "douyin",
    scriptText,
    scriptHash: hash,
    scores: legacyScores,
    predictedBucket: selected.bucket,
    predictedCenter: selected.center,
    probabilityDistribution: distributionForBucket(selected.bucket),
    anchors: [
      {
        title: "同类内容历史锚点",
        composite: Math.max(4, Number((multiFactor.composite - 0.3).toFixed(1))),
        actualBucket: selected.bucket,
        note: "基于多因素融合和历史复盘的综合锚点。"
      }
    ],
    confidence: confidenceFor(scriptText, multiFactor.composite),
    platformFit: fit,
    notes,
    rationales: rationalesFor(legacyScores, selected),
    counterfactuals: [
      "如果前三秒没有直接抛出冲突或收益，点赞中枢可能下移一个区间。",
      "如果评论区出现强争议或大量 @ 朋友，实际表现可能上探当前区间上沿。"
    ],
    calibrationHypothesis:
      `本条通过 ${ALL_FACTOR_KEYS.length} 因子融合评估（含启发式/历史/知识/LLM 四层）；复盘时重点对比预测点赞区间与实际点赞偏差。`,
    immutableConfirmed: false,
    modelMode,
    factorScores: multiFactor,
    factorConfig,
    llmAvailable: llmResult.available,
    llmModelId: llmResult.modelId,
    extraInputs,
    qualityGrade: qualityGrade(multiFactor.composite),
    unevaluatedFactors: [
      "封面设计（影响点击率 30-50%）",
      extraInputs?.postingTime ? undefined : "发布时间段（影响初始流量池）",
      "账号粉丝活跃度",
    ].filter(Boolean) as string[],
  };
}
