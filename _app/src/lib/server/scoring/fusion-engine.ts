import type {
  FactorConfig,
  FactorEvaluation,
  FactorSource,
  MultiFactorScore,
  ScoringFactorKey,
} from "@/lib/domain/scoring-factors";
import { ALL_FACTOR_KEYS, FACTOR_META } from "@/lib/domain/scoring-factors";

/**
 * Fuse multiple factor evaluations into a single composite score.
 *
 * Algorithm:
 * 1. Filter enabled factors (via config or evaluation.enabled)
 * 2. Resolve weights (config override → default)
 * 3. Apply confidence decay (< 0.5)
 * 4. Apply degraded decay (×0.3)
 * 5. Normalise weights and compute weighted sum
 * 6. Compute sub-scores per source layer
 */
export function fuseFactors(
  evaluations: FactorEvaluation[],
  config?: FactorConfig[]
): MultiFactorScore {
  // Build a config lookup
  const cfgMap = new Map<ScoringFactorKey, FactorConfig>();
  if (config) {
    for (const c of config) cfgMap.set(c.key, c);
  }

  // Filter enabled factors
  const enabled = evaluations.filter((e) => {
    const cfg = cfgMap.get(e.key);
    return cfg?.enabled ?? e.enabled;
  });

  if (enabled.length === 0) {
    return emptyScore();
  }

  // Resolve raw weights
  const rawWeights = enabled.map((e) => {
    const cfg = cfgMap.get(e.key);
    return cfg?.weightOverride ?? FACTOR_META[e.key].defaultWeight;
  });

  const totalRaw = rawWeights.reduce((s, w) => s + w, 0);

  // Compute effective weights with decay
  const adjusted = enabled.map((e, i) => {
    let w = rawWeights[i] / totalRaw; // normalised
    if (e.confidence < 0.5) w *= e.confidence * 2; // confidence decay
    if (e.degraded) w *= 0.3; // degraded decay
    return { eval: e, weight: w };
  });

  const totalAdj = adjusted.reduce((s, a) => s + a.weight, 0);

  // Build fusion weights record
  const fusionWeights: Record<string, number> = {};
  for (const a of adjusted) {
    fusionWeights[a.eval.key] = Number(((a.weight / totalAdj) * 100).toFixed(1));
  }

  // Compute composite
  const composite = adjusted.reduce((s, a) => s + a.eval.score * (a.weight / totalAdj), 0);

  // Compute sub-scores per source layer
  const sourceScores: Partial<Record<FactorSource, number>> = {};
  const sourceFactors: Partial<Record<FactorSource, typeof adjusted>> = {};
  for (const a of adjusted) {
    const src = a.eval.source;
    if (!sourceFactors[src]) sourceFactors[src] = [];
    sourceFactors[src]!.push(a);
  }
  for (const [src, factors] of Object.entries(sourceFactors)) {
    const totalW = factors.reduce((s, a) => s + a.weight, 0);
    if (totalW > 0) {
      sourceScores[src as FactorSource] = factors.reduce(
        (s, a) => s + a.eval.score * (a.weight / totalW),
        0
      );
    }
  }

  const degradedFactors = enabled.filter((e) => e.degraded).map((e) => e.key);
  const activeFactorCount = enabled.filter((e) => !e.degraded).length;

  return {
    factors: enabled.map((e, i) => ({
      ...e,
      weight: Number(((rawWeights[i] / totalAdj) * 100).toFixed(1)),
    })),
    composite: Number(composite.toFixed(1)),
    heuristicSubScore: Number((sourceScores.heuristic ?? 0).toFixed(1)),
    llmSubScore: sourceScores.llm != null ? Number(sourceScores.llm.toFixed(1)) : undefined,
    historicalSubScore: sourceScores.historical != null ? Number(sourceScores.historical.toFixed(1)) : undefined,
    knowledgeSubScore: Number((sourceScores.knowledge ?? 0).toFixed(1)),
    activeFactorCount,
    degradedFactors,
    fusionWeights,
  };
}

/**
 * Map multi-factor scores back to the legacy 4-key scores record.
 * Maintains backward compatibility with existing UI and file protocol.
 *
 * v2 (16-factor): Blends new factors into legacy dimensions:
 *   hook       = hook_strength × 0.6 + title_formula_power × 0.3 + emotional_trigger_density × 0.1
 *   structure  = (narrative_structure + (10 - completion_risk)) / 2
 *   execution  = interaction_potential × 0.5 + product_demo_quality × 0.3 + content_tool_combo × 0.2
 *   composite  = fusion composite
 */
export function mapToLegacyScores(mfs: MultiFactorScore): {
  hook: number;
  structure: number;
  execution: number;
  composite: number;
} {
  const findScore = (key: ScoringFactorKey) => {
    const f = mfs.factors.find((e) => e.key === key);
    return f?.score ?? 5;
  };

  // Hook: blend hook_strength + title_formula_power + emotional_trigger_density
  const hookStrength = findScore("hook_strength");
  const titleFormulaPower = findScore("title_formula_power");
  const emotionalTrigger = findScore("emotional_trigger_density");
  const hook = hookStrength * 0.6 + titleFormulaPower * 0.3 + emotionalTrigger * 0.1;

  // Structure: existing formula
  const completionRisk = findScore("completion_risk");
  const narrativeStructure = findScore("narrative_structure");
  const legacyStructure = Math.max(
    1,
    Math.min(10, (narrativeStructure + (10 - completionRisk)) / 2)
  );

  // Execution: blend interaction_potential + product_demo_quality + content_tool_combo
  const interactionPotential = findScore("interaction_potential");
  const productDemo = findScore("product_demo_quality");
  const toolCombo = findScore("content_tool_combo");
  const execution = interactionPotential * 0.5 + productDemo * 0.3 + toolCombo * 0.2;

  return {
    hook: Number(hook.toFixed(1)),
    structure: Number(legacyStructure.toFixed(1)),
    execution: Number(execution.toFixed(1)),
    composite: mfs.composite,
  };
}

function emptyScore(): MultiFactorScore {
  return {
    factors: [],
    composite: 5,
    heuristicSubScore: 5,
    knowledgeSubScore: 5,
    activeFactorCount: 0,
    degradedFactors: ALL_FACTOR_KEYS.slice(),
    fusionWeights: {},
  };
}
