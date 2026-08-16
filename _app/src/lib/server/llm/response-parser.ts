import type { ScoringFactorKey } from "@/lib/domain/scoring-factors";

export type LLMFactorResult = {
  score: number;
  rationale: string;
  evidence: string[];
};

export type LLMAnalysisResponse = {
  emotional_arc: LLMFactorResult;
  topic_relevance: LLMFactorResult;
  audience_match: LLMFactorResult;
  content_originality: LLMFactorResult;
};

const LLM_FACTOR_KEYS: ScoringFactorKey[] = [
  "emotional_arc",
  "topic_relevance",
  "audience_match",
  "content_originality",
];

/**
 * Parse the raw LLM JSON response into a structured analysis.
 * Returns `null` if parsing or validation fails.
 */
export function parseLLMResponse(raw: string): LLMAnalysisResponse | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn("[LLM] JSON parse failed");
    return null;
  }

  const result: Partial<LLMAnalysisResponse> = {};

  for (const key of LLM_FACTOR_KEYS) {
    const entry = parsed[key];
    if (!entry || typeof entry !== "object") {
      console.warn(`[LLM] Missing or invalid factor: ${key}`);
      return null;
    }

    const obj = entry as Record<string, unknown>;
    const score = typeof obj.score === "number" ? obj.score : Number(obj.score);
    if (Number.isNaN(score) || score < 1 || score > 10) {
      console.warn(`[LLM] Invalid score for ${key}: ${obj.score}`);
      return null;
    }

    result[key as keyof LLMAnalysisResponse] = {
      score: Math.round(score),
      rationale: typeof obj.rationale === "string" ? obj.rationale.slice(0, 100) : "",
      evidence: Array.isArray(obj.evidence)
        ? (obj.evidence as unknown[]).filter((e): e is string => typeof e === "string").slice(0, 3)
        : [],
    };
  }

  return result as LLMAnalysisResponse;
}
