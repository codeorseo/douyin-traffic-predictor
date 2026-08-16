"use client";

import { useState } from "react";
import {
  ArrowUpCircle,
  Check,
  Eye,
  EyeOff,
  Lightbulb,
  Scale,
  TrendingDown,
  TrendingUp,
  X
} from "lucide-react";
import type {
  ObservationCandidate,
  ObservationPattern,
  ObservationStore,
  ScoringRule
} from "@/lib/domain/types";
import { FACTOR_META } from "@/lib/domain/scoring-factors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import { TrendPanel } from "@/components/observations/trend-panel";

type Tab = "observations" | "patterns" | "rules";

const TABS: Array<{ id: Tab; label: string; icon: typeof Eye }> = [
  { id: "observations", label: "复盘观察", icon: Eye },
  { id: "patterns", label: "跨样本规律", icon: Lightbulb },
  { id: "rules", label: "正式评分规则", icon: Scale }
];

export function ObservationsClient({
  initialObservations,
  initialStore
}: {
  initialObservations: ObservationCandidate[];
  initialStore: ObservationStore;
}) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<Tab>("observations");
  const [observations, setObservations] = useState(initialObservations);
  const [store, setStore] = useState(initialStore);
  const [selectedObsIds, setSelectedObsIds] = useState<Set<string>>(new Set());
  const [selectedPatIds, setSelectedPatIds] = useState<Set<string>>(new Set());
  const [showPromotePattern, setShowPromotePattern] = useState(false);
  const [showPromoteRule, setShowPromoteRule] = useState(false);
  const [loading, setLoading] = useState(false);

  /* ---- Observation actions ---- */
  async function updateStatus(obsId: string, status: ObservationCandidate["status"]) {
    try {
      const res = await fetch("/api/observations", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ observationId: obsId, status })
      });
      if (!res.ok) throw new Error((await res.json()).error || "更新失败");
      const data = await res.json();
      setStore(data.store);
      setObservations((prev) =>
        prev.map((o) => (o.id === obsId ? { ...o, status } : o))
      );
      toast.success(status === "accepted" ? "已接受该观察" : "已忽略该观察");
    } catch (err) {
      toast.error(String(err));
    }
  }

  function toggleObsSelect(id: string) {
    setSelectedObsIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /* ---- Pattern promotion ---- */
  async function handlePromotePattern(formData: {
    title: string;
    description: string;
    direction: ObservationPattern["direction"];
  }) {
    setLoading(true);
    try {
      const res = await fetch("/api/observations/patterns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          observationIds: Array.from(selectedObsIds),
          ...formData
        })
      });
      if (!res.ok) throw new Error((await res.json()).error || "提升失败");
      const data = await res.json();
      const newStatuses: Record<string, ObservationCandidate["status"]> = {};
      for (const id of selectedObsIds) {
        newStatuses[id] = "accepted";
      }
      setStore((prev) => ({
        ...prev,
        patterns: [data.pattern, ...prev.patterns],
        statuses: { ...prev.statuses, ...newStatuses }
      }));
      setObservations((prev) =>
        prev.map((o) => (selectedObsIds.has(o.id) ? { ...o, status: "accepted" } : o))
      );
      setSelectedObsIds(new Set());
      setShowPromotePattern(false);
      toast.success(`已将 ${selectedObsIds.size} 条观察提升为跨样本规律`);
    } catch (err) {
      toast.error(String(err));
    } finally {
      setLoading(false);
    }
  }

  /* ---- Rule promotion ---- */
  async function handlePromoteRule(formData: {
    name: string;
    dimension: ScoringRule["dimension"];
    weightAdjustment: number;
    condition: string;
  }) {
    setLoading(true);
    try {
      const res = await fetch("/api/observations/rules", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          patternIds: Array.from(selectedPatIds),
          ...formData
        })
      });
      if (!res.ok) throw new Error((await res.json()).error || "提升失败");
      const data = await res.json();
      setStore((prev) => ({
        ...prev,
        rules: [data.rule, ...prev.rules],
        patterns: prev.patterns.map((p) =>
          selectedPatIds.has(p.id) ? { ...p, promotedAt: data.rule.createdAt } : p
        )
      }));
      setSelectedPatIds(new Set());
      setShowPromoteRule(false);
      toast.success(`已将 ${selectedPatIds.size} 条规律提升为评分规则`);
    } catch (err) {
      toast.error(String(err));
    } finally {
      setLoading(false);
    }
  }

  async function toggleRule(ruleId: string) {
    try {
      const res = await fetch(`/api/observations/rules/${ruleId}`, { method: "PATCH" });
      if (!res.ok) throw new Error((await res.json()).error || "操作失败");
      const data = await res.json();
      setStore((prev) => ({
        ...prev,
        rules: prev.rules.map((r) => (r.id === ruleId ? data.rule : r))
      }));
      toast.success(data.rule.active ? "规则已启用" : "规则已禁用");
    } catch (err) {
      toast.error(String(err));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">观察与评分规则</h1>
        <p className="mt-2 text-sm text-slate-600">
          复盘生成观察 → 跨样本规律沉淀 → 正式评分规则，逐层提升可信度。
        </p>
      </div>

      {/* Trend dashboard */}
      <TrendPanel />

      {/* Tab bar */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex border-b border-slate-200">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const count =
              tab.id === "observations"
                ? observations.length
                : tab.id === "patterns"
                  ? store.patterns.length
                  : store.rules.length;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? "border-tide text-tide"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{count}</span>
              </button>
            );
          })}
        </div>

        {/* ---- Tab content ---- */}
        {activeTab === "observations" && (
          <ObservationsTab
            observations={observations}
            selectedIds={selectedObsIds}
            onToggleSelect={toggleObsSelect}
            onAccept={(id) => updateStatus(id, "accepted")}
            onReject={(id) => updateStatus(id, "rejected")}
            onPromote={() => setShowPromotePattern(true)}
            canPromote={selectedObsIds.size >= 2}
          />
        )}
        {activeTab === "patterns" && (
          <PatternsTab
            patterns={store.patterns}
            selectedIds={selectedPatIds}
            onToggleSelect={(id) =>
              setSelectedPatIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onPromote={() => setShowPromoteRule(true)}
            canPromote={selectedPatIds.size >= 1}
          />
        )}
        {activeTab === "rules" && (
          <RulesTab rules={store.rules} onToggle={toggleRule} />
        )}
      </div>

      {/* ---- Promote Pattern Dialog ---- */}
      {showPromotePattern ? (
        <PromotePatternDialog
          count={selectedObsIds.size}
          loading={loading}
          onClose={() => setShowPromotePattern(false)}
          onSubmit={handlePromotePattern}
        />
      ) : null}

      {/* ---- Promote Rule Dialog ---- */}
      {showPromoteRule ? (
        <PromoteRuleDialog
          count={selectedPatIds.size}
          loading={loading}
          onClose={() => setShowPromoteRule(false)}
          onSubmit={handlePromoteRule}
        />
      ) : null}
    </div>
  );
}

/* ================================================================== */
/* Tab components                                                      */
/* ================================================================== */

function ObservationsTab({
  observations,
  selectedIds,
  onToggleSelect,
  onAccept,
  onReject,
  onPromote,
  canPromote
}: {
  observations: ObservationCandidate[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onPromote: () => void;
  canPromote: boolean;
}) {
  if (!observations.length) {
    return (
      <EmptyState
        icon={Eye}
        title="还没有观察候选"
        description="完成一次复盘后，系统会从偏差结论中自动生成观察候选。"
        action={{ label: "去内容池查看待复盘内容", href: "/contents?status=retro_due" }}
      />
    );
  }
  return (
    <div>
      {selectedIds.size > 0 ? (
        <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <span className="text-sm text-slate-700">
            已选 <span className="font-medium text-tide">{selectedIds.size}</span> 条观察
          </span>
          <span className="text-xs text-slate-400">（需 ≥ 2 条才能提升为规律）</span>
          <Button variant="primary" size="sm" disabled={!canPromote} className="ml-auto" onClick={onPromote}>
            <ArrowUpCircle className="h-3.5 w-3.5" />
            提升为跨样本规律
          </Button>
        </div>
      ) : null}
      <div className="divide-y divide-slate-100">
        {observations.map((obs) => (
          <article key={obs.id} className="flex gap-4 p-5">
            <button
              onClick={() => onToggleSelect(obs.id)}
              disabled={obs.status === "rejected"}
              className="mt-0.5 shrink-0"
            >
              <div
                className={`h-4 w-4 rounded border ${
                  selectedIds.has(obs.id)
                    ? "border-tide bg-tide"
                    : "border-slate-300"
                }`}
              >
                {selectedIds.has(obs.id) ? (
                  <Check className="h-4 w-4 text-white" />
                ) : null}
              </div>
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="font-medium text-slate-900">{obs.title}</h2>
                <Badge tone={obs.status === "accepted" ? "green" : obs.status === "rejected" ? "slate" : "amber"}>
                  {obsStatusLabel(obs.status)}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-slate-500">来自：{obs.sourceTitle}</p>
              <p className="mt-1 text-sm text-slate-700">证据：{obs.evidence}</p>
              {obs.status === "candidate" ? (
                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => onAccept(obs.id)}>
                    <Check className="h-3.5 w-3.5" />
                    接受
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => onReject(obs.id)}>
                    <X className="h-3.5 w-3.5" />
                    忽略
                  </Button>
                </div>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function PatternsTab({
  patterns,
  selectedIds,
  onToggleSelect,
  onPromote,
  canPromote
}: {
  patterns: ObservationPattern[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onPromote: () => void;
  canPromote: boolean;
}) {
  if (!patterns.length) {
    return (
      <EmptyState
        icon={Lightbulb}
        title="还没有跨样本规律"
        description="在「复盘观察」Tab 中接受 ≥ 2 条观察后，可提升为跨样本规律。"
      />
    );
  }
  return (
    <div>
      {selectedIds.size > 0 ? (
        <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <span className="text-sm text-slate-700">
            已选 <span className="font-medium text-tide">{selectedIds.size}</span> 条规律
          </span>
          <Button variant="primary" size="sm" disabled={!canPromote} className="ml-auto" onClick={onPromote}>
            <ArrowUpCircle className="h-3.5 w-3.5" />
            提升为评分规则
          </Button>
        </div>
      ) : null}
      <div className="divide-y divide-slate-100">
        {patterns.map((pat) => (
          <article key={pat.id} className="flex gap-4 p-5">
            <button onClick={() => onToggleSelect(pat.id)} className="mt-0.5 shrink-0">
              <div
                className={`h-4 w-4 rounded border ${
                  selectedIds.has(pat.id)
                    ? "border-tide bg-tide"
                    : "border-slate-300"
                }`}
              >
                {selectedIds.has(pat.id) ? (
                  <Check className="h-4 w-4 text-white" />
                ) : null}
              </div>
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="font-medium text-slate-900">{pat.title}</h2>
                <div className="flex items-center gap-2">
                  <DirectionBadge direction={pat.direction} />
                  {pat.promotedAt ? (
                    <Badge tone="green">已入规则</Badge>
                  ) : null}
                </div>
              </div>
              <p className="mt-1 text-sm text-slate-700">{pat.description}</p>
              <p className="mt-1 text-xs text-slate-500">
                来源观察 {pat.sourceObservationIds.length} 条 · 覆盖 {pat.sampleCount} 条样本
              </p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function RulesTab({
  rules,
  onToggle
}: {
  rules: ScoringRule[];
  onToggle: (id: string) => void;
}) {
  if (!rules.length) {
    return (
      <EmptyState
        icon={Scale}
        title="还没有正式评分规则"
        description="在「跨样本规律」Tab 中选择 ≥ 1 条规律后，可提升为正式评分规则。"
      />
    );
  }
  return (
    <div className="divide-y divide-slate-100">
      {rules.map((rule) => (
        <article key={rule.id} className="flex items-start gap-4 p-5">
          <div className="mt-0.5 shrink-0">
            {rule.weightAdjustment > 0 ? (
              <TrendingUp className="h-5 w-5 text-success" />
            ) : (
              <TrendingDown className="h-5 w-5 text-danger" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="font-medium text-slate-900">{rule.name}</h2>
              <div className="flex items-center gap-2">
                <Badge tone={rule.active ? "green" : "slate"}>
                  {rule.active ? "启用中" : "已禁用"}
                </Badge>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {dimensionLabel(rule.dimension)}
                </span>
              </div>
            </div>
            <p className="mt-1 text-sm text-slate-700">{rule.condition}</p>
            <p className="mt-1 text-sm font-medium text-slate-800">
              权重调整：{rule.weightAdjustment > 0 ? "+" : ""}
              {rule.weightAdjustment}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              来源规律 {rule.sourcePatternIds.length} 条
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => onToggle(rule.id)}
            >
              {rule.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {rule.active ? "禁用" : "启用"}
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}

/* ================================================================== */
/* Dialogs                                                             */
/* ================================================================== */

function PromotePatternDialog({
  count,
  loading,
  onClose,
  onSubmit
}: {
  count: number;
  loading: boolean;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    description: string;
    direction: ObservationPattern["direction"];
  }) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [direction, setDirection] = useState<ObservationPattern["direction"]>("neutral");
  const valid = title.trim() && description.trim();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
        <h2 className="text-lg font-semibold">提升为跨样本规律</h2>
        <p className="mt-1 text-sm text-slate-500">
          将选中的 {count} 条观察归纳为一条可复用的规律。
        </p>
        <div className="mt-5 space-y-4">
          <FormField label="规律标题" required>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：开头 3 秒点名用户显著提升完播" />
          </FormField>
          <FormField label="规律描述" required>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="描述这条规律的核心逻辑和适用场景..."
              rows={3}
            />
          </FormField>
          <FormField label="影响方向">
            <Select value={direction} onChange={(e) => setDirection(e.target.value as ObservationPattern["direction"])}>
              <option value="positive">正向（提升点赞预期）</option>
              <option value="negative">负向（降低点赞预期）</option>
              <option value="neutral">中性（需结合场景判断）</option>
            </Select>
          </FormField>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" loading={loading} disabled={!valid} onClick={() => onSubmit({ title, description, direction })}>
            确认提升
          </Button>
        </div>
      </div>
    </div>
  );
}

function PromoteRuleDialog({
  count,
  loading,
  onClose,
  onSubmit
}: {
  count: number;
  loading: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    dimension: ScoringRule["dimension"];
    weightAdjustment: number;
    condition: string;
  }) => void;
}) {
  const [name, setName] = useState("");
  const [dimension, setDimension] = useState<ScoringRule["dimension"]>("hook");
  const [weight, setWeight] = useState("0.5");
  const [condition, setCondition] = useState("");
  const valid = name.trim() && condition.trim() && !isNaN(Number(weight));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
        <h2 className="text-lg font-semibold">提升为正式评分规则</h2>
        <p className="mt-1 text-sm text-slate-500">
          将选中的 {count} 条规律固化为可影响预测评分的规则。
        </p>
        <div className="mt-5 space-y-4">
          <FormField label="规则名称" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例：开头点名用户加分" />
          </FormField>
          <FormField label="评分维度">
            <Select value={dimension} onChange={(e) => setDimension(e.target.value as ScoringRule["dimension"])}>
              <option value="hook">开头吸引力 (hook)</option>
              <option value="structure">内容结构 (structure)</option>
              <option value="execution">互动扩散 (execution)</option>
              <option value="composite">综合分 (composite)</option>
            </Select>
          </FormField>
          <FormField label="权重调整（正=加分，负=扣分）" required>
            <Input
              type="number"
              step="0.1"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="0.5"
            />
          </FormField>
          <FormField label="触发条件描述" required>
            <Textarea
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              placeholder="描述何时应触发这条规则..."
              rows={3}
            />
          </FormField>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" loading={loading} disabled={!valid} onClick={() => onSubmit({ name, dimension, weightAdjustment: Number(weight), condition })}>
            确认提升
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Helpers                                                             */
/* ================================================================== */

function obsStatusLabel(status: ObservationCandidate["status"]) {
  return { candidate: "候选", accepted: "已接受", rejected: "已忽略" }[status] || status;
}

function DirectionBadge({ direction }: { direction: ObservationPattern["direction"] }) {
  const config = {
    positive: { tone: "green" as const, label: "正向" },
    negative: { tone: "red" as const, label: "负向" },
    neutral: { tone: "slate" as const, label: "中性" }
  }[direction];
  return <Badge tone={config.tone}>{config.label}</Badge>;
}

function dimensionLabel(d: ScoringRule["dimension"]) {
  const legacy: Record<string, string> = {
    hook: "开头吸引力",
    structure: "内容结构",
    execution: "互动扩散",
    composite: "综合分",
  };
  if (legacy[d]) return legacy[d];
  // 16-factor keys: look up label from FACTOR_META if available.
  return FACTOR_META[d as keyof typeof FACTOR_META]?.label || d;
}
