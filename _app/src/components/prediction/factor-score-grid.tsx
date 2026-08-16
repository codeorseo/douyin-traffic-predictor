"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import type { FactorEvaluation, FactorSource, MultiFactorScore } from "@/lib/domain/scoring-factors";
import { ALL_FACTOR_KEYS, FACTOR_GROUPS, FACTOR_META } from "@/lib/domain/scoring-factors";

type Props = {
  factorScores: MultiFactorScore;
  /** Read-only mode hides interactive elements */
  readOnly?: boolean;
};

const SOURCE_COLORS: Record<FactorSource, { bar: string; bg: string; badge: string }> = {
  heuristic: { bar: "bg-tide", bg: "bg-tide/5", badge: "bg-tide/10 text-tide" },
  llm: { bar: "bg-moss", bg: "bg-moss/5", badge: "bg-moss/10 text-moss" },
  historical: { bar: "bg-amber-500", bg: "bg-amber-50", badge: "bg-amber-100 text-amber-700" },
  knowledge: { bar: "bg-violet-500", bg: "bg-violet-50", badge: "bg-violet-100 text-violet-700" },
};

function barColor(score: number, degraded: boolean, source: FactorSource) {
  if (degraded) return "bg-slate-300";
  if (score >= 7) return SOURCE_COLORS[source].bar;
  if (score >= 4) return "bg-amber-400";
  return "bg-clay";
}

export function FactorScoreGrid({ factorScores, readOnly }: Props) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const sources: FactorSource[] = ["heuristic", "llm", "historical", "knowledge"];

  return (
    <div className="space-y-4">
      {/* Composite summary */}
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="text-3xl font-bold text-slate-800">{factorScores.composite}</div>
        <div className="text-sm text-slate-600">
          <div className="font-medium">综合评分 / 10</div>
          <div>{factorScores.activeFactorCount}/{ALL_FACTOR_KEYS.length} 因子生效</div>
          {factorScores.degradedFactors.length > 0 && (
            <div className="mt-1 flex items-center gap-1 text-amber-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              {factorScores.degradedFactors.length} 项因子简化评估
            </div>
          )}
        </div>
        {/* Sub-scores */}
        <div className="ml-auto flex flex-wrap gap-3 text-xs text-slate-500">
          <span>启发式 {factorScores.heuristicSubScore}</span>
          {factorScores.llmSubScore != null && <span>LLM {factorScores.llmSubScore}</span>}
          {factorScores.historicalSubScore != null && <span>历史 {factorScores.historicalSubScore}</span>}
          <span>知识 {factorScores.knowledgeSubScore}</span>
        </div>
      </div>

      {/* 4-quadrant grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {sources.map((source) => {
          const group = FACTOR_GROUPS[source];
          const factors = factorScores.factors.filter((f) => f.source === source);
          const colors = SOURCE_COLORS[source];

          return (
            <div key={source} className={`rounded-lg border border-slate-200 p-4 ${colors.bg}`}>
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-700">{group.label}</h4>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors.badge}`}>
                  {group.weightPct}
                </span>
              </div>
              <div className="space-y-2">
                {factors.map((f) => (
                  <FactorRow
                    key={f.key}
                    factor={f}
                    expanded={expandedKey === f.key}
                    onToggle={() => setExpandedKey(expandedKey === f.key ? null : f.key)}
                  />
                ))}
                {factors.length === 0 && (
                  <p className="text-xs text-slate-400">该层无因子</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FactorRow({
  factor,
  expanded,
  onToggle,
}: {
  factor: FactorEvaluation;
  expanded: boolean;
  onToggle: () => void;
}) {
  const meta = FACTOR_META[factor.key];
  const pct = Math.round((factor.score / 10) * 100);

  return (
    <div className={factor.degraded ? "opacity-50" : ""}>
      <button
        type="button"
        className="flex w-full items-center gap-2 text-left"
        onClick={onToggle}
      >
        <span className="w-16 shrink-0 text-xs font-medium text-slate-600">
          {meta.label}
        </span>
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all ${barColor(factor.score, factor.degraded, factor.source)}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="w-8 shrink-0 text-right text-xs font-semibold text-slate-700">
          {factor.score}
        </span>
        <span className="w-8 shrink-0 text-right text-[10px] text-slate-400">
          {factor.weight.toFixed(0)}%
        </span>
        {factor.degraded && <AlertTriangle className="h-3 w-3 text-amber-500" />}
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        )}
      </button>
      {expanded && (
        <div className="mt-2 rounded bg-white/60 p-3 text-xs text-slate-600 space-y-1">
          <p><span className="font-medium">理由：</span>{factor.rationale}</p>
          {factor.evidence.length > 0 && (
            <p><span className="font-medium">证据：</span>{factor.evidence.join("；")}</p>
          )}
          <p>
            <span className="font-medium">置信度：</span>
            {(factor.confidence * 100).toFixed(0)}%
            {factor.degraded && " (简化)"}
          </p>
        </div>
      )}
    </div>
  );
}
