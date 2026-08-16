"use client";

import type { FactorConfig, FactorSource, ScoringFactorKey } from "@/lib/domain/scoring-factors";
import { ALL_FACTOR_KEYS, FACTOR_META } from "@/lib/domain/scoring-factors";

type Props = {
  configs: FactorConfig[];
  onChange: (configs: FactorConfig[]) => void;
};

const SOURCE_BADGE: Record<FactorSource, string> = {
  heuristic: "bg-tide/10 text-tide",
  llm: "bg-moss/10 text-moss",
  historical: "bg-amber-100 text-amber-700",
  knowledge: "bg-violet-100 text-violet-700",
};

export function FactorConfigPanel({ configs, onChange }: Props) {
  const totalWeight = configs
    .filter((c) => c.enabled)
    .reduce((s, c) => s + (c.weightOverride ?? FACTOR_META[c.key].defaultWeight), 0);

  function updateConfig(key: ScoringFactorKey, patch: Partial<FactorConfig>) {
    onChange(
      configs.map((c) => (c.key === key ? { ...c, ...patch } : c))
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <h4 className="text-sm font-semibold text-slate-700">因子权重配置</h4>
      <p className="text-xs text-slate-500">
        关闭不需要的因子，或拖动滑块调整权重。权重会自动归一化。
      </p>

      <div className="space-y-2">
        {configs.map((cfg) => {
          const meta = FACTOR_META[cfg.key];
          const rawWeight = cfg.weightOverride ?? meta.defaultWeight;
          const normalisedPct = cfg.enabled && totalWeight > 0
            ? ((rawWeight / totalWeight) * 100).toFixed(1)
            : "0";

          return (
            <div
              key={cfg.key}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm ${
                cfg.enabled ? "bg-slate-50" : "bg-slate-100 opacity-50"
              }`}
            >
              {/* Toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={cfg.enabled}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  cfg.enabled ? "bg-tide" : "bg-slate-300"
                }`}
                onClick={() => updateConfig(cfg.key, { enabled: !cfg.enabled })}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                    cfg.enabled ? "translate-x-4.5" : "translate-x-0.5"
                  }`}
                />
              </button>

              {/* Label + badge */}
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="w-16 shrink-0 text-xs font-medium text-slate-700">
                  {meta.label}
                </span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${SOURCE_BADGE[meta.source]}`}>
                  {meta.source}
                </span>
              </div>

              {/* Slider */}
              <input
                type="range"
                min={1}
                max={100}
                value={Math.round(rawWeight * 100)}
                disabled={!cfg.enabled}
                className="h-1 w-24 accent-tide"
                onChange={(e) =>
                  updateConfig(cfg.key, {
                    weightOverride: Number(e.target.value) / 100,
                  })
                }
              />

              {/* Normalised weight */}
              <span className="w-10 shrink-0 text-right text-xs text-slate-500">
                {normalisedPct}%
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-slate-400">
        启用 {configs.filter((c) => c.enabled).length}/{configs.length} 因子 · 归一化权重合计 {totalWeight > 0 ? "100%" : "—"}
      </p>
    </div>
  );
}

/** Build default FactorConfig[] from metadata */
export function buildDefaultConfigs(): FactorConfig[] {
  return ALL_FACTOR_KEYS.map((key) => ({
    key,
    enabled: true,
  }));
}
