"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ChevronDown, ChevronUp, FileUp, Layers, Lock, Plus, Settings, Wand2, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { PredictionDraft, PostingTime, ScriptOption } from "@/lib/domain/types";
import { POSTING_TIME_LABELS } from "@/lib/domain/types";
import type { FactorConfig } from "@/lib/domain/scoring-factors";
import { Button } from "@/components/ui/button";
import { DouyinFitBars } from "@/components/platform-fit/douyin-fit-bars";
import { FactorScoreGrid } from "./factor-score-grid";
import { FactorConfigPanel, buildDefaultConfigs } from "./factor-config-panel";
import { PredictionSummary } from "./prediction-summary";
import { BatchPrediction } from "./batch-prediction";
import { CenterShiftCallout } from "./center-shift-callout";
import { useToast } from "@/components/ui/toast";

function CollapsibleSection({
  title,
  defaultOpen = false,
  children
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <button
        type="button"
        className="flex w-full items-center justify-between px-5 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
        onClick={() => setOpen(!open)}
      >
        <span>{title}</span>
        {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>
      {open && <div className="border-t border-slate-100 px-5 py-4">{children}</div>}
    </section>
  );
}

export function PredictionFlow() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const toast = useToast();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scriptText, setScriptText] = useState("");
  const [scripts, setScripts] = useState<ScriptOption[]>([]);
  const [selectedScriptId, setSelectedScriptId] = useState("");
  const [draft, setDraft] = useState<PredictionDraft | null>(null);
  const [calibrationInfo, setCalibrationInfo] = useState<{
    sampleSize: number;
    bucketHitRate: number;
    avgDeviationPct: number;
    activeRulesCount: number;
    calibrated: boolean;
  } | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState("");
  const [predictionJsonPath, setPredictionJsonPath] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [scriptLoading, setScriptLoading] = useState(false);
  const [showFactorConfig, setShowFactorConfig] = useState(false);
  const [factorConfigs, setFactorConfigs] = useState<FactorConfig[]>(buildDefaultConfigs);
  const [pending, startTransition] = useTransition();
  const [appendMode, setAppendMode] = useState(false);
  const [baseContentId, setBaseContentId] = useState<string | null>(null);
  const [mode, setMode] = useState<"single" | "batch">("single");
  const [inputTitle, setInputTitle] = useState("");
  const [inputHashtags, setInputHashtags] = useState("");
  const [inputPostingTime, setInputPostingTime] = useState<PostingTime | "">("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    const requestedScriptId = searchParams.get("newPrediction");
    const append = searchParams.get("append") === "true";
    if (requestedScriptId && !open) {
      setOpen(true);
      setAppendMode(append);
      if (append) setBaseContentId(requestedScriptId);
    }
  }, [open, searchParams]);

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    async function loadScripts() {
      setScriptLoading(true);
      try {
        const res = await fetch("/api/projects/default/scripts");
        const data = await res.json();
        if (!ignore && res.ok) setScripts(data.scripts || []);
      } catch {
        if (!ignore) setScripts([]);
      } finally {
        if (!ignore) setScriptLoading(false);
      }
    }
    loadScripts();
    return () => {
      ignore = true;
    };
  }, [open]);

  useEffect(() => {
    const requestedScriptId = searchParams.get("newPrediction");
    if (!open || !requestedScriptId || scriptLoading || scripts.length === 0) return;
    const selected = scripts.find((script) => script.id === requestedScriptId);
    if (!selected) return;
    setSelectedScriptId(selected.id);
    setScriptText(selected.text);
    setError("");
  }, [open, scriptLoading, scripts, searchParams]);

  function reset() {
    setStep(1);
    setScriptText("");
    setSelectedScriptId("");
    setDraft(null);
    setCalibrationInfo(null);
    setConfirmText("");
    setError("");
    setShowFactorConfig(false);
    setAppendMode(false);
    setBaseContentId(null);
    setInputTitle("");
    setInputHashtags("");
    setInputPostingTime("");
    setPredictionJsonPath(null);
    setConfirming(false);
  }

  function closeFlow() {
    setOpen(false);
    reset();
    if (searchParams.has("newPrediction")) router.replace(pathname || "/contents", { scroll: false });
  }

  function selectScript(scriptId: string) {
    setSelectedScriptId(scriptId);
    const selected = scripts.find((script) => script.id === scriptId);
    if (selected) setScriptText(selected.text);
  }

  async function loadFile(file?: File) {
    if (!file) return;
    setScriptText(await file.text());
  }

  async function generateDraft() {
    setError("");
    const res = await fetch("/api/projects/default/predictions/draft", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        scriptText,
        factorConfig: factorConfigs,
        extraInputs: {
          ...(inputTitle.trim() ? { title: inputTitle.trim() } : {}),
          ...(inputHashtags.trim() ? { hashtags: inputHashtags.split(/[,，#\s]+/).filter(Boolean) } : {}),
          ...(inputPostingTime ? { postingTime: inputPostingTime } : {}),
        }
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "生成预测草稿失败。");
      toast.error(data.error || "生成预测草稿失败。");
      return;
    }
    setDraft(data.draft);
    setCalibrationInfo(data.calibration || null);
    setStep(2);
  }

  async function confirm() {
    if (!draft) return;
    if (confirmText !== "确认") {
      setError("请先在输入框中输入「确认」。");
      toast.error("请先在输入框中输入「确认」。");
      return;
    }
    setError("");
    setConfirming(true);
    const mode = appendMode ? "append_version" : "new";
    try {
      const res = await fetch("/api/projects/default/predictions/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          draft,
          confirmation: confirmText,
          mode,
          ...(baseContentId ? { baseContentId } : {})
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "确认锁定失败。");
        toast.error(data.error || "确认锁定失败。");
        setConfirming(false);
        return;
      }
      toast.success("预测已锁定，数据已写入。");
      setPredictionJsonPath(data.predictionJsonPath || null);
      setStep(3);
    } catch {
      setError("确认请求失败，请检查网络。");
      toast.error("确认请求失败，请检查网络。");
    } finally {
      setConfirming(false);
    }
  }

  const dialog = open ? (
        <div className="pointer-events-auto fixed inset-0 z-[9999] overflow-y-auto bg-ink/50 p-3 sm:p-6">
          <div className="pointer-events-auto mx-auto my-3 w-full max-w-4xl overflow-hidden rounded-lg bg-white shadow-soft sm:my-0">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6 sm:py-4">
              <div>
                <h2 className="text-lg font-semibold">新建抖音预测</h2>
                <p className="text-sm text-slate-500">第 {Math.min(step, 2)} 步，共 2 步</p>
              </div>
              <button
                className="rounded-md p-2 hover:bg-slate-100"
                onClick={closeFlow}
                aria-label="关闭"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {step === 1 ? (
              <div className="p-4 sm:p-6">
                {/* Mode tabs */}
                <div className="mb-4 flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
                  <button
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                      mode === "single" ? "bg-white text-ink shadow-sm" : "text-slate-600 hover:text-slate-800"
                    }`}
                    onClick={() => setMode("single")}
                  >
                    单条预测
                  </button>
                  <button
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                      mode === "batch" ? "bg-white text-ink shadow-sm" : "text-slate-600 hover:text-slate-800"
                    }`}
                    onClick={() => setMode("batch")}
                  >
                    <Layers className="inline h-3.5 w-3.5 mr-1" />
                    批量预测
                  </button>
                </div>

                {mode === "batch" ? (
                  <BatchPrediction
                    scripts={scripts}
                    onClose={() => setMode("single")}
                  />
                ) : (
                  <>
                <div className="mb-4 inline-flex rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">
                  抖音 · 短视频
                </div>
                <label className="mb-4 block text-sm font-medium text-slate-700">
                  从已有脚本选择
                  <select
                    className="mt-2 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-tide"
                    value={selectedScriptId}
                    onChange={(event) => selectScript(event.target.value)}
                  >
                    <option value="">
                      {scriptLoading
                        ? "正在读取已有脚本..."
                        : scripts.length
                          ? "不选择，直接粘贴新脚本"
                          : "暂无已有脚本，直接粘贴或上传"}
                    </option>
                    {scripts.map((script) => (
                      <option key={script.id} value={script.id}>
                        {script.title}
                      </option>
                    ))}
                  </select>
                  {selectedScriptId ? (
                    <span className="mt-2 block text-xs text-slate-500">
                      已载入所选脚本，可以继续编辑后再生成预测草稿。
                    </span>
                  ) : null}
                </label>
                <textarea
                  className="min-h-[260px] w-full resize-y rounded-lg border border-slate-300 p-4 leading-7 outline-none focus:border-tide sm:min-h-[320px]"
                  placeholder="粘贴脚本内容，或上传 Markdown 文件..."
                  value={scriptText}
                  onChange={(event) => setScriptText(event.target.value)}
                />

                {/* Extra inputs: title, hashtags, posting time */}
                <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500">补充发布信息（可选，提升预测准确度）</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs text-slate-600">计划标题</span>
                      <input
                        className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-tide"
                        placeholder="留空则从脚本首行提取"
                        value={inputTitle}
                        onChange={(e) => setInputTitle(e.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-slate-600">预计发布时段</span>
                      <select
                        className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-tide"
                        value={inputPostingTime}
                        onChange={(e) => setInputPostingTime(e.target.value as PostingTime | "")}
                      >
                        <option value="">还没想好</option>
                        {Object.entries(POSTING_TIME_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                      <span className="mt-1 block text-[11px] text-slate-500">
                        预测假设，发布后可改。
                      </span>
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-xs text-slate-600">话题词 / Hashtag（用 # 或逗号分隔，3-5 个）</span>
                    <input
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-tide"
                      placeholder="#职场 #AI工具 #效率 #打工人必备"
                      value={inputHashtags}
                      onChange={(e) => setInputHashtags(e.target.value)}
                    />
                  </label>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
                  <span>{scriptText.replace(/\s/g, "").length} 字</span>
                  <div className="flex gap-3">
                    <input
                      ref={inputRef}
                      hidden
                      type="file"
                      accept=".md,.markdown,text/markdown,text/plain"
                      onChange={(event) => loadFile(event.target.files?.[0])}
                    />
                    <Button variant="secondary" onClick={() => inputRef.current?.click()}>
                      <FileUp className="h-4 w-4" />
                      上传文稿
                    </Button>
                    <Button variant="primary" loading={pending} disabled={!scriptText.trim()} onClick={generateDraft}>
                      <Wand2 className="h-4 w-4" />
                      生成预测草稿
                    </Button>
                  </div>
                </div>
                {error ? <p className="mt-4 text-sm text-clay">{error}</p> : null}
                  </>
                )}
              </div>
            ) : null}

            {step === 2 && draft ? (
              <div className="space-y-4 p-4 sm:p-6">
                {/* Engine info — subtle badge */}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <div className={`h-1.5 w-1.5 rounded-full ${
                    draft.modelMode === "multi_factor" ? "bg-success" :
                    draft.modelMode === "multi_factor_degraded" ? "bg-warning" : "bg-slate-400"
                  }`} />
                  <span>
                    {draft.modelMode === "multi_factor" ? "AI 辅助预测" :
                     draft.modelMode === "multi_factor_degraded" ? "AI 辅助预测（简化模式）" :
                     calibrationInfo?.calibrated ? "历史数据校准" : "基础预测模式"}
                    {draft.llmAvailable ? "" : " · AI 未连接"}
                  </span>
                  {calibrationInfo?.calibrated && (
                    <>
                      <span className="mx-1">·</span>
                      <span>样本 {calibrationInfo.sampleSize} 条</span>
                      <span>命中率 {(calibrationInfo.bucketHitRate * 100).toFixed(0)}%</span>
                    </>
                  )}
                </div>

                {/* Quality grade + unevaluated factors */}
                {draft.qualityGrade && (
                  <div className="flex flex-wrap items-start gap-3">
                    <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${
                      draft.qualityGrade === "A" ? "bg-emerald-50 text-emerald-700" :
                      draft.qualityGrade === "B" ? "bg-blue-50 text-blue-700" :
                      draft.qualityGrade === "C" ? "bg-amber-50 text-amber-700" :
                      "bg-red-50 text-red-700"
                    }`}>
                      脚本质量：{draft.qualityGrade}
                    </div>
                    {draft.unevaluatedFactors && draft.unevaluatedFactors.length > 0 && (
                      <div className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        以下因素影响实际点赞/播放但未纳入评分：{draft.unevaluatedFactors.join("、")}
                      </div>
                    )}
                  </div>
                )}

                {/* Plain-language summary */}
                <PredictionSummary draft={draft} />

                {/* Prediction card — prominent */}
                <section className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="text-xl font-semibold">{draft.title}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        预测区间：{draft.predictedBucket} · 中枢：{draft.predictedCenter.toLocaleString("zh-CN")} · 信心：{confidenceLabel(draft.confidence)}
                      </p>
                    </div>
                  </div>

                  {/* Probability distribution — visible by default, compact */}
                  <div className="mt-5 space-y-1.5">
                    <h4 className="text-xs font-medium text-slate-500">概率分布</h4>
                    {Object.entries(draft.probabilityDistribution).map(([bucket, value]) => (
                      <div key={bucket} className="grid grid-cols-[70px_1fr_44px] items-center gap-3 text-sm">
                        <span>{bucket}</span>
                        <div className="h-2 rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-moss" style={{ width: `${value}%` }} />
                        </div>
                        <span className="text-right text-slate-600">{value}%</span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Prediction rationale — visible */}
                <section className="rounded-lg border border-slate-200 bg-white p-5">
                  <h4 className="text-sm font-semibold">预测依据</h4>
                  <ul className="mt-3 space-y-2 text-sm text-slate-700">
                    {draft.rationales.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-tide" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Collapsible: detailed factor scores */}
                <CollapsibleSection title="查看详细评分">
                  {draft.factorScores ? (
                    <FactorScoreGrid factorScores={draft.factorScores} />
                  ) : (
                    <div className="grid gap-3 md:grid-cols-4">
                      {Object.entries(draft.scores).map(([key, value]) => (
                        <div key={key} className="rounded-md bg-paper p-3">
                          <div className="text-xs text-slate-500">{scoreLabel(key)}</div>
                          <div className="mt-1 text-xl font-semibold">{value}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-4">
                    <button
                      type="button"
                      className="flex items-center gap-1 text-xs text-slate-500 hover:text-tide"
                      onClick={() => setShowFactorConfig(!showFactorConfig)}
                    >
                      <Settings className="h-3.5 w-3.5" />
                      {showFactorConfig ? "隐藏权重配置" : "自定义权重"}
                    </button>
                    {showFactorConfig && (
                      <div className="mt-3">
                        <FactorConfigPanel configs={factorConfigs} onChange={setFactorConfigs} />
                        <p className="mt-2 text-xs text-slate-500">
                          权重调整会在下一次生成预测草稿时生效。
                        </p>
                      </div>
                    )}
                  </div>
                </CollapsibleSection>

                {/* Collapsible: Douyin fit */}
                <CollapsibleSection title="查看抖音匹配度">
                  <DouyinFitBars fit={draft.platformFit} />
                </CollapsibleSection>

                {/* Calibration & Rules section (if applicable) */}
                {(draft.calibrationApplied || calibrationInfo?.calibrated) && (
                  <section className="rounded-lg border border-slate-200 bg-white p-5">
                    <h4 className="font-semibold">校准与规则</h4>
                    <p className="mt-1 text-xs text-slate-500">
                      这些规则来自团队历史复盘，用于校准本账号判断，不代表平台内部算法权重。
                    </p>
                    {draft.calibrationApplied?.centerShift && (
                      <CenterShiftCallout shift={draft.calibrationApplied.centerShift} sampleSize={draft.calibrationApplied.sampleSize} medianDeviationPct={draft.calibrationApplied.medianDeviationPct} />
                    )}
                    {draft.calibrationApplied && draft.calibrationApplied.appliedRules.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {draft.calibrationApplied.appliedRules.map((rule, idx) => (
                          <div key={rule.id || idx} className="flex items-start gap-3 rounded-md bg-paper p-3 text-sm">
                            <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${
                              rule.weightAdjustment > 0
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-red-100 text-red-700"
                            }`}>
                              {rule.weightAdjustment > 0 ? "+" : ""}{rule.weightAdjustment}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-slate-800">{rule.name}</div>
                              <div className="text-xs text-slate-500">
                                影响维度：{dimensionLabel(rule.dimension)} · 条件：{rule.condition}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 text-sm text-slate-600">
                        <p>已启用 {calibrationInfo?.activeRulesCount || 0} 条评分规则。</p>
                        <p className="mt-1 text-xs text-slate-500">
                          样本 {calibrationInfo?.sampleSize} 条 · 命中率 {(calibrationInfo?.bucketHitRate ?? 0) * 100}% · 平均偏差 {calibrationInfo?.avgDeviationPct != null ? `${calibrationInfo.avgDeviationPct > 0 ? "+" : ""}${calibrationInfo.avgDeviationPct}%` : "—"}
                        </p>
                      </div>
                    )}
                  </section>
                )}

                {/* Confirm section */}
                <section className="rounded-lg border border-slate-200 bg-white p-5">
                  <h4 className="font-semibold">确认锁定</h4>
                  {appendMode ? (
                    <p className="mt-2 text-sm text-slate-700">
                      新版预测会作为新版本写入，已有版本会保留，不会被覆盖。
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-slate-700">
                      确认后预测数据将写入文件，后续不可编辑。如果拍摄前改稿，只能追加新版本，不能覆盖当前预测。
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <input
                      className="h-11 w-48 rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-tide"
                      placeholder='输入"确认"'
                      value={confirmText}
                      onChange={(event) => setConfirmText(event.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={() => setStep(1)}>
                        上一步
                      </Button>
                      <Button
                        variant="danger"
                        loading={confirming}
                        disabled={confirmText !== "确认"}
                        onClick={confirm}
                      >
                        <Lock className="h-4 w-4" />
                        确认预测
                      </Button>
                    </div>
                  </div>
                  {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
                </section>
              </div>
            ) : null}
            {step === 3 ? (
              <div className="space-y-5 p-4 sm:p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100">
                    <Lock className="h-5 w-5 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">预测已锁定</h3>
                    <p className="text-sm text-slate-500">预测数据已写入本地 JSON 文件。</p>
                  </div>
                </div>

                {predictionJsonPath && (
                  <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-medium text-slate-500">JSON 文件路径</p>
                    <p className="mt-1 font-mono text-sm text-slate-700 break-all">{predictionJsonPath}</p>
                  </section>
                )}

                <div className="flex justify-end">
                  <Button variant="primary" onClick={() => { closeFlow(); startTransition(() => router.refresh()); }}>
                    完成
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null;

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)} data-prediction-trigger>
        <Plus className="h-4 w-4" />
        新建预测
      </Button>
      {mounted && dialog ? createPortal(dialog, document.body) : null}
    </>
  );
}

function confidenceLabel(value: PredictionDraft["confidence"]) {
  return { low: "低", medium: "中", high: "高" }[value];
}

function scoreLabel(key: string) {
  const labels: Record<string, string> = {
    hook: "开头吸引力",
    structure: "内容结构",
    execution: "互动扩散",
    composite: "综合分"
  };
  return labels[key] || key;
}

function dimensionLabel(dim: string) {
  const labels: Record<string, string> = {
    hook: "开头吸引力",
    structure: "内容结构",
    execution: "互动扩散",
    composite: "综合分"
  };
  return labels[dim] || dim;
}
