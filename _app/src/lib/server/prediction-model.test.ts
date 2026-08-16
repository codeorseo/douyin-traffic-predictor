import { describe, expect, it } from "vitest";
import type { PredictionDraft } from "@/lib/domain/types";
import type { MultiFactorScore } from "@/lib/domain/scoring-factors";
import { generatePredictionDraft } from "./prediction-engine";
import { applyCalibration, type CalibrationData } from "./prediction-model";

function emptyCalibration(overrides: Partial<CalibrationData> = {}): CalibrationData {
  return {
    sampleSize: 0,
    avgDeviationPct: 0,
    medianDeviationPct: 0,
    bucketHitRate: 0,
    directionCounts: {},
    activeRules: [],
    ...overrides,
  };
}

/** Builds a draft with stub 16-factor scores for fusion-engine tests. */
function draftWithFactors(scriptText: string, factorScoreOverrides: Partial<Record<string, number>> = {}): PredictionDraft {
  const base = generatePredictionDraft(scriptText);
  // Construct a minimal MultiFactorScore the fusion engine will accept.
  const factors = [
    { key: "hook_strength", source: "heuristic", score: 5, confidence: 0.8, weight: 12, enabled: true, rationale: "", evidence: [], degraded: false },
    { key: "narrative_structure", source: "heuristic", score: 5, confidence: 0.8, weight: 8, enabled: true, rationale: "", evidence: [], degraded: false },
    { key: "completion_risk", source: "heuristic", score: 5, confidence: 0.8, weight: 8, enabled: true, rationale: "", evidence: [], degraded: false },
    { key: "interaction_potential", source: "heuristic", score: 5, confidence: 0.8, weight: 7, enabled: true, rationale: "", evidence: [], degraded: false },
    { key: "title_formula_power", source: "heuristic", score: 5, confidence: 0.8, weight: 8, enabled: true, rationale: "", evidence: [], degraded: false },
  ].map((f) => ({ ...f, score: factorScoreOverrides[f.key] ?? f.score })) as MultiFactorScore["factors"];
  const factorScores: MultiFactorScore = {
    factors,
    composite: 5,
    heuristicSubScore: 5,
    knowledgeSubScore: 5,
    activeFactorCount: factors.length,
    degradedFactors: [],
    fusionWeights: {},
  };
  return { ...base, factorScores, modelMode: "multi_factor" };
}

describe("applyCalibration · systematic bias shift (P0)", () => {
  it("shifts predicted center DOWN when historical median says we over-estimate", () => {
    const draft = generatePredictionDraft(
      "# 中枢平移测试\n\n普通脚本，验证系统性高估时中枢被下修。"
    );
    const before = draft.predictedCenter;
    // Median +50% bias: we over-estimated by 50%, so center should drop.
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({ sampleSize: 5, medianDeviationPct: 50, avgDeviationPct: 50 })
    );
    expect(calibrated.predictedCenter).toBeLessThan(before);
    expect(calibrated.calibrationApplied?.centerShift).toBeDefined();
    expect(calibrated.calibrationApplied!.centerShift!.before).toBe(before);
    expect(calibrated.calibrationApplied!.centerShift!.after).toBeLessThan(before);
  });

  it("shifts predicted center UP when historical median says we under-estimate", () => {
    const draft = generatePredictionDraft(
      "# 上修测试\n\n普通脚本，验证系统性低估时中枢被上调。"
    );
    const before = draft.predictedCenter;
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({ sampleSize: 5, medianDeviationPct: -40, avgDeviationPct: -40 })
    );
    expect(calibrated.predictedCenter).toBeGreaterThan(before);
    expect(calibrated.calibrationApplied!.centerShift!.after).toBeGreaterThan(before);
  });

  it("respects the deadband — no shift for tiny median bias", () => {
    const draft = generatePredictionDraft("# 死区测试\n\n中位偏差很小不该触发平移。");
    const before = draft.predictedCenter;
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({ sampleSize: 5, medianDeviationPct: 3, avgDeviationPct: 3 })
    );
    expect(calibrated.predictedCenter).toBe(before);
    expect(calibrated.calibrationApplied?.centerShift).toBeUndefined();
  });

  it("median ignores outliers — mean would have over-shifted", () => {
    // Realistic case: 5 retros, one weird 1365% outlier. The MEAN is 280%
    // (massively biased by the outlier); the MEDIAN is 30% (the actual signal).
    // The shift must follow the median, not the mean.
    const draft = generatePredictionDraft("# 离群值耐受\n\n中位数应免疫离群值。");
    const beforeCenter = draft.predictedCenter;
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({
        sampleSize: 5,
        // mean biased by the outlier
        avgDeviationPct: 280,
        // median says actual bias is mild
        medianDeviationPct: 30,
      })
    );
    const shift = calibrated.calibrationApplied!.centerShift!;
    // Multiplier = 1 / 1.3 ≈ 0.77. Anything close to mean-driven (×0.26) is wrong.
    const ratio = shift.after / beforeCenter;
    expect(ratio).toBeGreaterThan(0.6); // not mean-driven
    expect(ratio).toBeLessThan(0.9); // but shifted
  });

  it("does nothing when sample size is below minimum threshold", () => {
    const draft = generatePredictionDraft("# 样本太少\n\n复盘不足 3 条时不校准。");
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({ sampleSize: 2, medianDeviationPct: 50 })
    );
    expect(calibrated.predictedCenter).toBe(draft.predictedCenter);
    expect(calibrated.calibrationApplied).toBeUndefined();
  });
});

describe("applyCalibration · architectural drift fix (P1)", () => {
  it("does NOT recompute composite from the dead three-dim formula", () => {
    // The old bug: pumping hook/structure/execution by +4 each recomputed
    // composite via hook*0.35 + structure*0.3 + execution*0.35, completely
    // bypassing the 16-factor model. Verify that's gone.
    const draft = draftWithFactors("# 旧公式不再触发\n\n规则只调老维度时 composite 不能动。");
    const compositeBefore = draft.factorScores!.composite;
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({
        sampleSize: 5,
        activeRules: [
          { id: "r1", name: "L", dimension: "hook", weightAdjustment: 4, condition: "", sourcePatternIds: [], createdAt: "", active: true },
          { id: "r2", name: "L", dimension: "structure", weightAdjustment: 4, condition: "", sourcePatternIds: [], createdAt: "", active: true },
          { id: "r3", name: "L", dimension: "execution", weightAdjustment: 4, condition: "", sourcePatternIds: [], createdAt: "", active: true },
        ],
      })
    );
    expect(calibrated.factorScores?.composite).toBe(compositeBefore);
    expect(calibrated.calibrationApplied!.appliedRules).toHaveLength(3);
  });

  it("rule targeting a 16-factor key adjusts that factor's score and re-fuses", () => {
    const draft = draftWithFactors("# 因子规则\n\n规则指向 hook_strength 时应调对应因子。");
    const compositeBefore = draft.factorScores!.composite;
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({
        sampleSize: 5,
        activeRules: [
          { id: "r1", name: "强化 hook_strength", dimension: "hook_strength", weightAdjustment: 3, condition: "", sourcePatternIds: [], createdAt: "", active: true },
        ],
      })
    );
    const adjustedFactor = calibrated.factorScores!.factors.find((f) => f.key === "hook_strength");
    expect(adjustedFactor?.score).toBe(8); // 5 + 3
    expect(calibrated.factorScores!.composite).toBeGreaterThan(compositeBefore);
  });

  it("composite-dimension rule adjusts composite directly", () => {
    const draft = draftWithFactors("# 综合分规则\n\n规则指向 composite 直接调整综合分。");
    const compositeBefore = draft.scores.composite;
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({
        sampleSize: 5,
        activeRules: [
          { id: "r1", name: "综合微调", dimension: "composite", weightAdjustment: 1.5, condition: "", sourcePatternIds: [], createdAt: "", active: true },
        ],
      })
    );
    expect(calibrated.scores.composite).toBeCloseTo(compositeBefore + 1.5, 1);
  });

  it("center shift and rule adjustment compose without clobbering each other", () => {
    const draft = draftWithFactors("# 叠加测试\n\n中枢平移与规则应当能同时生效。");
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({
        sampleSize: 5,
        medianDeviationPct: 40,
        activeRules: [
          { id: "r1", name: "加分", dimension: "hook_strength", weightAdjustment: 2, condition: "", sourcePatternIds: [], createdAt: "", active: true },
        ],
      })
    );
    // Both signals visible
    expect(calibrated.calibrationApplied?.centerShift).toBeDefined();
    expect(calibrated.calibrationApplied?.appliedRules).toHaveLength(1);
  });
});

describe("applyCalibration · record-keeping", () => {
  it("records inactive rules as NOT applied", () => {
    const draft = generatePredictionDraft("# 失活规则\n\nactive=false 不应被应用。");
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({
        sampleSize: 5,
        medianDeviationPct: 20,
        activeRules: [
          { id: "r-on", name: "On", dimension: "composite", weightAdjustment: 0.5, condition: "", sourcePatternIds: [], createdAt: "", active: true },
          { id: "r-off", name: "Off", dimension: "composite", weightAdjustment: 5, condition: "", sourcePatternIds: [], createdAt: "", active: false },
        ],
      })
    );
    expect(calibrated.calibrationApplied!.appliedRules).toHaveLength(1);
    expect(calibrated.calibrationApplied!.appliedRules[0].id).toBe("r-on");
  });

  it("populates calibrationApplied when only the center shift fires (no rules)", () => {
    const draft = generatePredictionDraft("# 只有平移\n\n无规则但有中枢平移时仍需出 calibrationApplied。");
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({ sampleSize: 4, medianDeviationPct: 25 })
    );
    expect(calibrated.calibrationApplied).toBeDefined();
    expect(calibrated.calibrationApplied!.centerShift).toBeDefined();
    expect(calibrated.calibrationApplied!.appliedRules).toHaveLength(0);
  });

  it("omits calibrationApplied entirely when there's nothing to report", () => {
    const draft = generatePredictionDraft("# 全静默\n\n无平移无规则时不出 calibrationApplied。");
    const calibrated = applyCalibration(
      draft,
      emptyCalibration({ sampleSize: 5, medianDeviationPct: 2 })
    );
    expect(calibrated.calibrationApplied).toBeUndefined();
  });
});
