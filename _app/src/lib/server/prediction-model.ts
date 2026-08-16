import type { CalibrationApplied, Confidence, PredictionDraft, ScoringRule } from "@/lib/domain/types";
import type { FactorEvaluation, ScoringFactorKey } from "@/lib/domain/scoring-factors";
import { ALL_FACTOR_KEYS } from "@/lib/domain/scoring-factors";
import {
  bucketForComposite,
  bucketForLikes,
  distributionForBucket,
  qualityGrade,
} from "./prediction-engine";
import { fuseFactors, mapToLegacyScores } from "./scoring/fusion-engine";

/**
 * Calibration data derived from historical retros.
 * Used to adjust raw model predictions based on actual performance.
 */
export type CalibrationData = {
  /** Total number of completed retros */
  sampleSize: number;
  /** Average deviation % across retros — display only; skewed by outliers */
  avgDeviationPct: number;
  /** Median deviation % — robust against outliers, drives the center shift */
  medianDeviationPct: number;
  /** Bucket hit rate (0-1) */
  bucketHitRate: number;
  /** Per-direction counts */
  directionCounts: Record<string, number>;
  /** Active scoring rules that should adjust predictions */
  activeRules: ScoringRule[];
};

/** Minimum retros before any historical adjustment kicks in. */
const MIN_SAMPLES_FOR_CALIBRATION = 3;
/** Below this median |deviation %| we skip the shift — noise floor. */
const CENTER_SHIFT_DEADBAND_PCT = 5;
/** Hard cap on a single shift to prevent runaway corrections. */
const CENTER_SHIFT_MAX_PCT = 70;
/** Set of all 16-factor keys for fast dimension-classification. */
const FACTOR_KEY_SET = new Set<string>(ALL_FACTOR_KEYS);

/**
 * Metadata about the model that produced a prediction.
 * Displayed in the UI to indicate prediction source.
 */
export type ModelMeta = {
  /** Unique model identifier */
  id: string;
  /** Human-readable model name */
  name: string;
  /** Model version */
  version: string;
  /** Whether this model uses real external API */
  isExternal: boolean;
  /** Whether calibration was applied */
  calibrated: boolean;
  /** Description of the model's approach */
  description: string;
};

/**
 * Abstract prediction model interface.
 * Any prediction backend (heuristic, ML, external API) must implement this.
 */
export interface PredictionModel {
  /** Model metadata */
  meta: ModelMeta;

  /**
   * Generate a prediction draft from a script.
   * The draft is NOT yet confirmed/locked.
   */
  generateDraft(scriptText: string, calibration?: CalibrationData): PredictionDraft;

  /**
   * Validate that the model can operate with current configuration.
   * Returns an error message if not ready, or null if OK.
   */
  validate(): string | null;
}

/**
 * Apply calibration adjustments to a raw prediction draft.
 *
 * Two independent sources of adjustment, kept distinct:
 *   1. SYSTEMATIC BIAS SHIFT (automatic): the historical median deviation %
 *      shifts predictedCenter, then bucket is re-derived from the shifted
 *      center via bucketForLikes. The composite and factor scores are NOT
 *      touched — bias correction lives in the OUTPUT layer.
 *
 *   2. MANUAL SCORING RULES (curated): rules created via the observation
 *      pipeline. Their dimension decides how they apply:
 *        - any of the 16 ScoringFactorKey   → adjust that factor's score and
 *                                              re-run the fusion engine
 *        - "composite"                       → add the adjustment directly to
 *                                              the fused composite
 *        - "hook"/"structure"/"execution"    → legacy view only; we log the
 *                                              rule but DO NOT recompute the
 *                                              composite from the dead
 *                                              three-dim formula (that was
 *                                              the architectural drift bug)
 */
export function applyCalibration(
  draft: PredictionDraft,
  calibration: CalibrationData
): PredictionDraft {
  if (calibration.sampleSize < MIN_SAMPLES_FOR_CALIBRATION) return draft;

  const appliedRules: Array<{
    id: string;
    name: string;
    dimension: string;
    weightAdjustment: number;
    condition: string;
  }> = [];

  // ----- Stage 1: manual rules -----
  let scores = { ...draft.scores };
  let factorScores = draft.factorScores;
  let composite = scores.composite;

  // Bucket rules by where they apply.
  const factorAdjustments = new Map<ScoringFactorKey, number>();
  let compositeDelta = 0;

  for (const rule of calibration.activeRules) {
    if (!rule.active) continue;
    appliedRules.push({
      id: rule.id,
      name: rule.name,
      dimension: rule.dimension,
      weightAdjustment: rule.weightAdjustment,
      condition: rule.condition,
    });

    if (FACTOR_KEY_SET.has(rule.dimension)) {
      const key = rule.dimension as ScoringFactorKey;
      factorAdjustments.set(key, (factorAdjustments.get(key) ?? 0) + rule.weightAdjustment);
    } else if (rule.dimension === "composite") {
      compositeDelta += rule.weightAdjustment;
    }
    // hook/structure/execution: recorded, not auto-applied — those are
    // legacy display dimensions only; rules created against them survive but
    // don't reach into the 16-factor model.
  }

  // Apply 16-factor adjustments by re-fusing.
  if (factorScores && factorAdjustments.size > 0) {
    const adjustedEvals: FactorEvaluation[] = factorScores.factors.map((f) => {
      const delta = factorAdjustments.get(f.key);
      if (delta == null) return f;
      return { ...f, score: clamp(f.score + delta, 1, 10) };
    });
    const refused = fuseFactors(adjustedEvals, draft.factorConfig);
    factorScores = refused;
    composite = refused.composite;
    scores = mapToLegacyScores(refused);
  }

  if (compositeDelta !== 0) {
    composite = clamp(composite + compositeDelta, 1, 10);
    scores = { ...scores, composite };
  }

  // Re-derive center from possibly-shifted composite. This is the model's
  // best guess BEFORE historical bias correction.
  const rawSelected = bucketForComposite(composite);
  const rawCenter = rawSelected.center;
  const rawBucket = rawSelected.bucket;

  // ----- Stage 2: systematic bias shift -----
  // Sign convention (matches RetroDraft.deviationPct): positive = we
  // OVER-estimated (predicted > actual). So a positive median bias means we
  // should LOWER the center. Multiplier = 1 / (1 + median/100) keeps the
  // shift bounded for large deviations.
  const medianBias = calibration.medianDeviationPct;
  let finalCenter = rawCenter;
  let finalBucket = rawBucket;
  let centerShift: CalibrationApplied["centerShift"];

  if (Math.abs(medianBias) >= CENTER_SHIFT_DEADBAND_PCT) {
    const cappedBias = clamp(medianBias, -CENTER_SHIFT_MAX_PCT, CENTER_SHIFT_MAX_PCT);
    const multiplier = 1 / (1 + cappedBias / 100);
    finalCenter = Math.max(1, Math.round(rawCenter * multiplier));
    finalBucket = bucketForLikes(finalCenter);
    const direction = medianBias > 0 ? "高估" : "低估";
    const absPct = Math.abs(cappedBias).toFixed(0);
    centerShift = {
      before: rawCenter,
      after: finalCenter,
      bucketBefore: rawBucket,
      bucketAfter: finalBucket,
      reason: `过去 ${calibration.sampleSize} 条复盘的偏差中位数为 ${cappedBias > 0 ? "+" : ""}${cappedBias.toFixed(0)}%（系统性${direction}），已把中枢从 ${rawCenter.toLocaleString("zh-CN")} 平移到 ${finalCenter.toLocaleString("zh-CN")}`,
    };
  }

  const notes = [
    ...draft.notes.filter((n) => !n.startsWith("当前是 P0 降级模式")),
    `校准基于 ${calibration.sampleSize} 条历史复盘 · 命中率 ${(calibration.bucketHitRate * 100).toFixed(0)}% · 偏差中位数 ${medianBias > 0 ? "+" : ""}${medianBias.toFixed(0)}% · 均值 ${calibration.avgDeviationPct > 0 ? "+" : ""}${calibration.avgDeviationPct.toFixed(0)}%`,
    ...(centerShift ? [centerShift.reason] : []),
    ...(appliedRules.length ? [`已应用 ${appliedRules.length} 条评分规则`] : []),
  ];

  const hasAdjustment = centerShift != null || appliedRules.length > 0;

  return {
    ...draft,
    scores: {
      hook: Number(scores.hook.toFixed(1)),
      structure: Number(scores.structure.toFixed(1)),
      execution: Number(scores.execution.toFixed(1)),
      composite: Number(composite.toFixed(1)),
    },
    factorScores,
    qualityGrade: qualityGrade(composite),
    predictedBucket: finalBucket,
    predictedCenter: finalCenter,
    probabilityDistribution: distributionForBucket(finalBucket),
    notes,
    calibrationApplied: hasAdjustment
      ? {
          sampleSize: calibration.sampleSize,
          bucketHitRate: calibration.bucketHitRate,
          avgDeviationPct: calibration.avgDeviationPct,
          medianDeviationPct: calibration.medianDeviationPct,
          centerShift,
          appliedRules,
        }
      : undefined,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
