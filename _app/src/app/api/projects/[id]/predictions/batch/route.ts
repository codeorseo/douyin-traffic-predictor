import { NextResponse } from "next/server";
import { generateMultiFactorDraft } from "@/lib/server/prediction-engine";
import { buildCalibrationData } from "@/lib/server/cheat-file-adapter";
import { applyCalibration } from "@/lib/server/prediction-model";
import type { FactorConfig } from "@/lib/domain/scoring-factors";
import type { PredictionDraft } from "@/lib/domain/types";

const MAX_BATCH_SIZE = 10;

export async function POST(request: Request) {
  const body = (await request.json()) as {
    scripts?: string[];
    factorConfig?: FactorConfig[];
  };

  const scripts = (body.scripts || []).map((s) => s.trim()).filter(Boolean);
  if (!scripts.length) {
    return NextResponse.json({ error: "请提供至少一篇脚本内容。" }, { status: 400 });
  }
  if (scripts.length > MAX_BATCH_SIZE) {
    return NextResponse.json({ error: `批量预测最多支持 ${MAX_BATCH_SIZE} 篇脚本。` }, { status: 400 });
  }

  // Build calibration once (shared across all predictions)
  const calibration = await buildCalibrationData();
  const shouldCalibrate = calibration.sampleSize >= 3;

  // Generate predictions sequentially (LLM calls may be rate-limited)
  const results: Array<{
    index: number;
    draft: PredictionDraft;
    error?: string;
  }> = [];

  for (let i = 0; i < scripts.length; i++) {
    try {
      let draft = await generateMultiFactorDraft(scripts[i], body.factorConfig);
      if (shouldCalibrate) {
        draft = applyCalibration(draft, calibration);
      }
      results.push({ index: i, draft });
    } catch (err) {
      results.push({
        index: i,
        draft: null as unknown as PredictionDraft,
        error: err instanceof Error ? err.message : "生成预测失败"
      });
    }
  }

  // Sort by predictedCenter descending (best predictions first)
  const sorted = [...results]
    .filter((r) => !r.error)
    .sort((a, b) => (b.draft.predictedCenter || 0) - (a.draft.predictedCenter || 0));
  const failed = results.filter((r) => r.error);

  return NextResponse.json({
    results: sorted,
    failed,
    total: scripts.length,
    successCount: sorted.length,
    failCount: failed.length,
    calibration: {
      sampleSize: calibration.sampleSize,
      bucketHitRate: calibration.bucketHitRate,
      avgDeviationPct: calibration.avgDeviationPct,
      activeRulesCount: calibration.activeRules.length,
      calibrated: shouldCalibrate
    }
  });
}
