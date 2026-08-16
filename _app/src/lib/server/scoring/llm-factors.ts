import type { FactorEvaluation, ScoringFactorKey } from "@/lib/domain/scoring-factors";
import { FACTOR_META } from "@/lib/domain/scoring-factors";
import { callLLM } from "../llm/llm-client";
import { buildAnalysisPrompt } from "../llm/prompt-builder";
import { parseLLMResponse } from "../llm/response-parser";
import type { LLMAnalysisResponse } from "../llm/response-parser";

const LLM_KEYS: ScoringFactorKey[] = [
  "emotional_arc",
  "topic_relevance",
  "audience_match",
  "content_originality",
];

/**
 * Layer 2 – LLM-powered deep analysis factors.
 *
 * Calls the LLM API to evaluate 4 dimensions:
 * emotional_arc, topic_relevance, audience_match, content_originality.
 *
 * On any failure (API unavailable, timeout, parse error), all 4 factors
 * fall back to degraded mode (score=5, confidence=0.3).
 */
export async function evaluateLLMFactors(
  scriptText: string,
  context?: {
    hotTopics?: string[];
    accountHistory?: string;
    contentCategory?: string;
    llmConfig?: import("../config").LLMConfig;
  }
): Promise<{ factors: FactorEvaluation[]; modelId?: string; available: boolean }> {
  const { system, user } = buildAnalysisPrompt(scriptText, context);

  const llmResult = await callLLM(system, user, context?.llmConfig);

  if (!llmResult) {
    return {
      factors: LLM_KEYS.map((key) => degradedFactor(key, "LLM 不可用或超时")),
      available: false,
    };
  }

  const analysis = parseLLMResponse(llmResult.text);
  if (!analysis) {
    return {
      factors: LLM_KEYS.map((key) => degradedFactor(key, "LLM 响应解析失败")),
      available: false,
    };
  }

  const factors: FactorEvaluation[] = LLM_KEYS.map((key) => {
    const res = analysis[key as keyof LLMAnalysisResponse];
    return {
      key,
      source: "llm" as const,
      score: res.score,
      confidence: 0.85,
      weight: FACTOR_META[key].defaultWeight,
      enabled: true,
      rationale: res.rationale,
      evidence: res.evidence,
      degraded: false,
    };
  });

  return { factors, modelId: llmResult.modelId, available: true };
}

function degradedFactor(key: ScoringFactorKey, rationale: string): FactorEvaluation {
  return {
    key,
    source: "llm",
    score: 5.0,
    confidence: 0.3,
    weight: FACTOR_META[key].defaultWeight,
    enabled: true,
    rationale,
    evidence: [],
    degraded: true,
  };
}
