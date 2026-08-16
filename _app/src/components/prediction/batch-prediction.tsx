"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Layers, Wand2, X, ArrowRight, Lock, AlertCircle } from "lucide-react";
import type { PredictionDraft, ScriptOption } from "@/lib/domain/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

type BatchResult = {
  index: number;
  draft: PredictionDraft;
  error?: string;
};

type BatchResponse = {
  results: BatchResult[];
  failed: Array<{ index: number; error: string }>;
  total: number;
  successCount: number;
  failCount: number;
  calibration: {
    sampleSize: number;
    bucketHitRate: number;
    avgDeviationPct: number;
    activeRulesCount: number;
    calibrated: boolean;
  };
};

const SEPARATOR_HINT = "用 --- 分隔每篇脚本（至少 2 篇）";

export function BatchPrediction({
  scripts,
  onClose
}: {
  scripts: ScriptOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pasteText, setPasteText] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<BatchResponse | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [progress, setProgress] = useState({ current: 0, total: 0 });

  function toggleScript(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function parseScripts(): string[] {
    // From paste text
    const pasted = pasteText
      .split(new RegExp("\\n---\\n|\\n---$|^---\\n"))
      .map((s) => s.trim())
      .filter(Boolean);

    // From selected existing scripts
    const selected = scripts
      .filter((s) => selectedIds.has(s.id))
      .map((s) => s.text);

    return [...selected, ...pasted];
  }

  const scriptCount = parseScripts().length;

  async function generate() {
    const allScripts = parseScripts();
    if (allScripts.length < 2) {
      setError("批量模式需要至少 2 篇脚本。");
      return;
    }
    if (allScripts.length > 10) {
      setError("批量模式最多支持 10 篇脚本。");
      return;
    }

    setError("");
    setResults(null);
    setProgress({ current: 0, total: allScripts.length });

    const res = await fetch("/api/projects/default/predictions/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scripts: allScripts })
    });
    const data: BatchResponse = await res.json();
    if (!res.ok) {
      setError(data.results ? "部分脚本生成失败。" : "批量预测失败。");
      toast.error("批量预测失败");
      return;
    }
    setResults(data);
    setProgress({ current: allScripts.length, total: allScripts.length });
    toast.success(`已生成 ${data.successCount} 条预测`);
  }

  async function confirmAll() {
    if (!results) return;
    setConfirming(true);
    let success = 0;
    let fail = 0;

    for (const result of results.results) {
      try {
        const res = await fetch("/api/projects/default/predictions/confirm", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            draft: result.draft,
            confirmation: "CONFIRM",
            mode: "new"
          })
        });
        if (res.ok) success++;
        else fail++;
      } catch {
        fail++;
      }
    }

    setConfirming(false);
    if (success > 0) {
      toast.success(`已锁定 ${success} 条预测${fail > 0 ? `，${fail} 条失败` : ""}`);
      startTransition(() => router.refresh());
      onClose();
    } else {
      toast.error("批量锁定失败");
    }
  }

  // Results view
  if (results) {
    return (
      <div className="space-y-5">
        {/* Summary header */}
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-ink">批量预测结果</h3>
            <p className="mt-1 text-sm text-slate-500">
              {results.successCount}/{results.total} 条生成成功，按预测点赞量从高到低排序
            </p>
          </div>
          {results.calibration?.calibrated && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
              已校准 · 样本 {results.calibration.sampleSize} 条
            </span>
          )}
        </div>

        {/* Results table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                <th className="px-4 py-2.5 font-medium">排名</th>
                <th className="px-4 py-2.5 font-medium">标题</th>
                <th className="px-4 py-2.5 font-medium">质量</th>
                <th className="px-4 py-2.5 font-medium">预测区间</th>
                <th className="px-4 py-2.5 font-medium">中枢点赞</th>
                <th className="px-4 py-2.5 font-medium">信心</th>
              </tr>
            </thead>
            <tbody>
              {results.results.map((r, idx) => (
                <tr key={r.draft.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-500">#{idx + 1}</td>
                  <td className="max-w-[240px] px-4 py-3">
                    <div className="font-medium text-ink truncate">{r.draft.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500 truncate">
                      {r.draft.scriptText.replace(/\s/g, "").slice(0, 40)}...
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {r.draft.qualityGrade && (
                      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        r.draft.qualityGrade === "A" ? "bg-emerald-100 text-emerald-700" :
                        r.draft.qualityGrade === "B" ? "bg-blue-100 text-blue-700" :
                        r.draft.qualityGrade === "C" ? "bg-amber-100 text-amber-700" :
                        "bg-red-100 text-red-700"
                      }`}>
                        {r.draft.qualityGrade}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{r.draft.predictedBucket}</td>
                  <td className="px-4 py-3 tabular-nums font-medium text-ink">
                    {r.draft.predictedCenter.toLocaleString("zh-CN")}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {confidenceLabel(r.draft.confidence)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Failed scripts */}
        {results.failed.length > 0 && (
          <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
            <AlertCircle className="inline h-4 w-4 mr-1.5" />
            {results.failed.length} 条脚本生成失败
          </div>
        )}

        {/* Confirm section */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h4 className="font-semibold text-sm">批量锁定</h4>
          <p className="mt-1.5 text-xs text-slate-600">
            确认后所有预测将写入文件，后续不可编辑。输入'确认'后一键锁定全部。
          </p>
          <div className="mt-3 flex items-center gap-3">
            <input
              className="h-9 w-32 rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-tide"
              placeholder="输入'确认'"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />
            <Button
              variant="danger"
              loading={confirming}
              disabled={confirmText !== "确认"}
              onClick={confirmAll}
            >
              <Lock className="h-4 w-4" />
              确认并锁定全部 {results.successCount} 条
            </Button>
            <Button variant="ghost" onClick={onClose}>
              返回
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Input view
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-ink">批量预测</h3>
        <p className="mt-1 text-sm text-slate-500">
          一次生成多篇预测，按预估点赞量排序，方便做排期决策。
        </p>
      </div>

      {/* Existing scripts selection */}
      {scripts.length > 0 && (
        <div>
          <label className="text-sm font-medium text-slate-700">从已有脚本选择（可多选）</label>
          <div className="mt-2 max-h-32 overflow-y-auto rounded-md border border-slate-200 bg-white">
            {scripts.map((script) => (
              <label
                key={script.id}
                className="flex cursor-pointer items-center gap-2.5 border-b border-slate-100 px-3 py-2 last:border-0 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(script.id)}
                  onChange={() => toggleScript(script.id)}
                  className="h-3.5 w-3.5 rounded border-slate-300"
                />
                <span className="text-sm text-slate-700 truncate">{script.title}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Paste text */}
      <div>
        <label className="text-sm font-medium text-slate-700">
          粘贴脚本内容
          <span className="ml-2 text-xs font-normal text-slate-500">{SEPARATOR_HINT}</span>
        </label>
        <Textarea
          className="mt-2 min-h-[200px] font-mono text-sm"
          placeholder={`脚本1的内容...\n\n---\n\n脚本2的内容...\n\n---\n\n脚本3的内容...`}
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
        />
      </div>

      {error && <p className="text-sm text-clay">{error}</p>}

      <div className="flex items-center justify-between border-t border-slate-100 pt-4">
        <span className="text-sm text-slate-500">
          已识别 <span className="font-semibold text-ink">{scriptCount}</span> 篇脚本
        </span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            返回单条模式
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={scriptCount < 2}
            onClick={generate}
          >
            <Wand2 className="h-4 w-4" />
            批量生成预测
          </Button>
        </div>
      </div>
    </div>
  );
}

function confidenceLabel(value?: string) {
  return { low: "低", medium: "中", high: "高" }[value || ""] || "-";
}
