import { NextResponse } from "next/server";
import { generateMultiFactorDraft } from "@/lib/server/prediction-engine";
import { buildCalibrationData } from "@/lib/server/cheat-file-adapter";
import { applyCalibration } from "@/lib/server/prediction-model";
import type { FactorConfig } from "@/lib/domain/scoring-factors";
import type { ExtraInputs } from "@/lib/domain/types";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    scriptText?: string;
    factorConfig?: FactorConfig[];
    extraInputs?: ExtraInputs;
  };
  const scriptText = body.scriptText?.trim();
  if (!scriptText) {
    return NextResponse.json({ error: "请先粘贴抖音脚本内容。" }, { status: 400 });
  }

  // Generate multi-factor draft (async: calls LLM, historical data)
  let draft = await generateMultiFactorDraft(scriptText, body.factorConfig, body.extraInputs);

  // Apply calibration if we have enough historical data
  const calibration = await buildCalibrationData();
  if (calibration.sampleSize >= 3) {
    draft = applyCalibration(draft, calibration);
  }

  return NextResponse.json({
    draft,
    calibration: {
      sampleSize: calibration.sampleSize,
      bucketHitRate: calibration.bucketHitRate,
      avgDeviationPct: calibration.avgDeviationPct,
      activeRulesCount: calibration.activeRules.length,
      calibrated: calibration.sampleSize >= 3
    }
  });
}
