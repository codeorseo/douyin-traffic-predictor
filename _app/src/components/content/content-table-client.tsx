"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Check,
  CheckSquare,
  Columns3,
  Download,
  FileCheck,
  Loader2,
  RefreshCw,
  Square,
  Trash2
} from "lucide-react";
import type { ContentItem, ContentStatus } from "@/lib/domain/types";
import {
  GOAL_LABELS,
  STRUCTURE_TYPE_LABELS,
  TOPIC_TYPE_LABELS
} from "@/lib/domain/types";
import { StatusBadge } from "@/components/content/status-badge";
import { DeviationIndicator } from "@/components/content/deviation-indicator";
import { PublishDialog } from "@/components/publish/publish-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { ClipboardList } from "lucide-react";
import { OnboardingGuide } from "@/components/onboarding/onboarding-guide";

/* ------------------------------------------------------------------ */
/* Column definitions                                                  */
/* ------------------------------------------------------------------ */

type ColumnDef = {
  key: string;
  label: string;
  defaultVisible: boolean;
  /** If true, column is always rendered regardless of toggle */
  required?: boolean;
};

const COLUMNS: ColumnDef[] = [
  { key: "title", label: "标题", defaultVisible: true, required: true },
  { key: "qualityGrade", label: "质量", defaultVisible: true },
  { key: "status", label: "状态", defaultVisible: true },
  { key: "predictedBucket", label: "预测区间", defaultVisible: true },
  { key: "deviationPct", label: "偏差", defaultVisible: true },
  { key: "confidence", label: "信心", defaultVisible: true },
  { key: "retroDueAt", label: "复盘时间", defaultVisible: true },
  { key: "actualLikes", label: "实际点赞", defaultVisible: false },
  { key: "contentTags", label: "标签", defaultVisible: false },
  { key: "publishedAt", label: "发布时间", defaultVisible: false },
  { key: "updatedAt", label: "更新时间", defaultVisible: false },
  { key: "nextAction", label: "下一步", defaultVisible: true, required: true }
];

/* ------------------------------------------------------------------ */
/* Status filters (shared with server page)                            */
/* ------------------------------------------------------------------ */

const statusFilters: Array<{ value: "all" | ContentStatus; label: string }> = [
  { value: "all", label: "全部" },
  { value: "draft", label: "待预测" },
  { value: "predicted", label: "已预测" },
  { value: "published", label: "已发布" },
  { value: "retro_due", label: "待复盘" },
  { value: "retro_done", label: "已复盘" }
];

/* ------------------------------------------------------------------ */
/* Main client component                                               */
/* ------------------------------------------------------------------ */

export function ContentTableClient({
  contents,
  activeStatus
}: {
  contents: ContentItem[];
  activeStatus: string;
}) {
  const toast = useToast();
  const [visibleCols, setVisibleCols] = useState<Set<string>>(
    () => new Set(COLUMNS.filter((c) => c.defaultVisible || c.required).map((c) => c.key))
  );
  const [showColPicker, setShowColPicker] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchAutoRetro, setBatchAutoRetro] = useState(false);

  const filtered = useMemo(
    () => {
      const rows =
        activeStatus && activeStatus !== "all"
          ? contents.filter((item) => item.status === activeStatus)
          : contents;
      return [...rows].sort((a, b) => workQueueRank(a) - workQueueRank(b));
    },
    [contents, activeStatus]
  );

  const colVisible = useCallback((key: string) => visibleCols.has(key), [visibleCols]);

  function toggleColumn(key: string) {
    setVisibleCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  /* Row selection */
  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((item) => item.id)));
    }
  }

  /* Batch actions */
  function exportSelected() {
    const items = contents.filter((c) => selected.has(c.id));
    if (!items.length) return;
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coc-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`已导出 ${items.length} 条内容`);
  }

  function exportSelectedMarkdown() {
    const items = contents.filter((c) => selected.has(c.id));
    if (!items.length) return;
    const md = items
      .map(
        (item) =>
          `## ${item.title}\n\n- 状态：${statusLabel(item.status)}\n- 预测区间：${item.predictedBucket || "-"}\n- 偏差：${item.deviationPct != null ? `${item.deviationPct}%` : "-"}\n- 信心：${confidenceLabel(item.confidence)}\n`
      )
      .join("\n---\n\n");
    const blob = new Blob([`# CoC 内容导出\n\n${md}`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coc-export-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`已导出 ${items.length} 条内容为 Markdown`);
  }

  async function batchAutoRetroAction() {
    setBatchAutoRetro(true);
    const ids = Array.from(selected);
    let success = 0;
    let fail = 0;
    try {
      for (const id of ids) {
        const res = await fetch("/api/auto-retro", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ contentId: id })
        });
        const data = await res.json();
        if (data.results?.[0]?.success) success++;
        else fail++;
      }
    } catch {
      fail = ids.length - success;
    } finally {
      setBatchAutoRetro(false);
    }
    toast.success(`批量自动复盘完成：成功 ${success} 条，失败 ${fail} 条`);
    setTimeout(() => window.location.reload(), 500);
  }

  /* Batch delete */
  const [batchDeleting, setBatchDeleting] = useState(false);

  async function batchDeleteAction() {
    const ids = Array.from(selected);
    if (!ids.length) return;
    const confirmed = window.confirm(`确定要删除选中的 ${ids.length} 条内容吗？此操作不可撤销。`);
    if (!confirmed) return;
    setBatchDeleting(true);
    let success = 0;
    let fail = 0;
    try {
      for (const id of ids) {
        const res = await fetch(`/api/projects/default/contents/${id}`, { method: "DELETE" });
        if (res.ok) success++;
        else fail++;
      }
    } catch {
      fail = ids.length - success;
    } finally {
      setBatchDeleting(false);
    }
    toast.success(`批量删除完成：成功 ${success} 条，失败 ${fail} 条`);
    setSelected(new Set());
    setTimeout(() => window.location.reload(), 500);
  }

  const allSelected = filtered.length > 0 && selected.size === filtered.length;
  const someSelected = selected.size > 0 && selected.size < filtered.length;

  return (
    <div className="space-y-0">
      {/* Status filters + Column selector */}
      <div className="rounded-t-lg border border-b-0 border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 p-4">
          {statusFilters.map((filter) => {
            const count =
              filter.value === "all"
                ? contents.length
                : contents.filter((item) => item.status === filter.value).length;
            const href = filter.value === "all" ? "/contents" : `/contents?status=${filter.value}`;
            const active = (activeStatus || "all") === filter.value;
            return (
              <Link
                key={filter.value}
                href={href}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  active ? "bg-ink text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {filter.label} {count}
              </Link>
            );
          })}

          <div className="ml-auto flex items-center gap-2">
            {/* Column picker */}
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowColPicker((v) => !v)}
              >
                <Columns3 className="h-4 w-4" />
                列
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
              {showColPicker ? (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowColPicker(false)} />
                  <div className="absolute right-0 top-full z-20 mt-1 w-48 rounded-lg border border-slate-200 bg-white py-2 shadow-lg">
                    <div className="px-3 py-1 text-xs font-medium text-slate-500">显示/隐藏列</div>
                    {COLUMNS.map((col) => (
                      <button
                        key={col.key}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-slate-50 disabled:opacity-50"
                        onClick={() => !col.required && toggleColumn(col.key)}
                        disabled={col.required}
                      >
                        {visibleCols.has(col.key) ? (
                          <Check className="h-3.5 w-3.5 text-tide" />
                        ) : (
                          <span className="h-3.5 w-3.5" />
                        )}
                        {col.label}
                        {col.required ? (
                          <span className="ml-auto text-xs text-slate-400">固定</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* Batch action bar */}
        {selected.size > 0 ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="text-sm font-medium text-slate-700">
              已选 <span className="text-tide">{selected.size}</span> 条
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={exportSelectedMarkdown}>
                <FileCheck className="h-3.5 w-3.5" />
                导出报告
              </Button>
              <Button variant="ghost" size="sm" onClick={batchAutoRetroAction} loading={batchAutoRetro}>
                <RefreshCw className="h-3.5 w-3.5" />
                一键复盘
              </Button>
              <Button variant="ghost" size="sm" onClick={batchDeleteAction} loading={batchDeleting}>
                <Trash2 className="h-3.5 w-3.5" />
                删除
              </Button>
            </div>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSelected(new Set())}>
              取消选择
            </Button>
          </div>
        ) : null}
      </div>

      {/* Table */}
      {filtered.length ? (
        <div className="overflow-x-auto rounded-b-lg border border-t-0 border-slate-200 bg-white">
          <table className="w-full min-w-[600px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="w-10 px-4 py-3">
                  <button onClick={toggleSelectAll} aria-label="全选">
                    {allSelected ? (
                      <CheckSquare className="h-4 w-4 text-tide" />
                    ) : someSelected ? (
                      <CheckSquare className="h-4 w-4 text-slate-400" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400" />
                    )}
                  </button>
                </th>
                {colVisible("title") && <th className="px-4 py-3 font-medium">标题</th>}
                {colVisible("qualityGrade") && <th className="px-4 py-3 font-medium">质量</th>}
                {colVisible("status") && <th className="px-4 py-3 font-medium">状态</th>}
                {colVisible("predictedBucket") && <th className="px-4 py-3 font-medium">预测区间</th>}
                {colVisible("deviationPct") && <th className="px-4 py-3 font-medium">偏差</th>}
                {colVisible("confidence") && <th className="px-4 py-3 font-medium">信心</th>}
                {colVisible("retroDueAt") && <th className="px-4 py-3 font-medium">复盘时间</th>}
                {colVisible("actualLikes") && <th className="px-4 py-3 font-medium">实际点赞</th>}
                {colVisible("contentTags") && <th className="px-4 py-3 font-medium">标签</th>}
                {colVisible("publishedAt") && <th className="px-4 py-3 font-medium">发布时间</th>}
                {colVisible("updatedAt") && <th className="px-4 py-3 font-medium">更新时间</th>}
                {colVisible("nextAction") && <th className="px-4 py-3 font-medium">下一步</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr
                  key={item.id}
                  className={`border-b border-slate-100 last:border-0 ${
                    selected.has(item.id) ? "bg-tide/5" : ""
                  }`}
                >
                  <td className="px-4 py-4">
                    <button onClick={() => toggleSelect(item.id)} aria-label={`选择 ${item.title}`}>
                      {selected.has(item.id) ? (
                        <CheckSquare className="h-4 w-4 text-tide" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-300" />
                      )}
                    </button>
                  </td>
                  {colVisible("title") && (
                    <td className="max-w-[320px] px-4 py-4">
                      <Link
                        className="font-medium text-ink hover:text-tide"
                        href={item.predictionPath ? `/predictions/${item.id}` : "/contents"}
                      >
                        {item.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="truncate">{item.id}</span>
                      </div>
                    </td>
                  )}
                  {colVisible("qualityGrade") && (
                    <td className="px-4 py-4">
                      {item.qualityGrade ? (
                        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          item.qualityGrade === "A" ? "bg-emerald-100 text-emerald-700" :
                          item.qualityGrade === "B" ? "bg-blue-100 text-blue-700" :
                          item.qualityGrade === "C" ? "bg-amber-100 text-amber-700" :
                          "bg-red-100 text-red-700"
                        }`}>
                          {item.qualityGrade}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  )}
                  {colVisible("status") && (
                    <td className="px-4 py-4">
                      <StatusBadge status={item.status} />
                    </td>
                  )}
                  {colVisible("predictedBucket") && (
                    <td className="px-4 py-4 text-slate-700">{item.predictedBucket || "-"}</td>
                  )}
                  {colVisible("deviationPct") && (
                    <td className="px-4 py-4">
                      <DeviationIndicator value={item.deviationPct} />
                    </td>
                  )}
                  {colVisible("confidence") && (
                    <td className="px-4 py-4 text-slate-700">{confidenceLabel(item.confidence)}</td>
                  )}
                  {colVisible("retroDueAt") && (
                    <td className="px-4 py-4">
                      <RetroTimeCell item={item} />
                    </td>
                  )}
                  {colVisible("actualLikes") && (
                    <td className="px-4 py-4 tabular-nums text-slate-700">
                      {item.actualLikes != null ? item.actualLikes.toLocaleString("zh-CN") : "-"}
                    </td>
                  )}
                  {colVisible("contentTags") && (
                    <td className="px-4 py-4 text-xs text-slate-500">
                      {item.contentTags ? (
                        <div className="flex flex-wrap gap-1">
                          {item.contentTags.topicType && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5">{TOPIC_TYPE_LABELS[item.contentTags.topicType]}</span>
                          )}
                          {item.contentTags.structureType && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5">{STRUCTURE_TYPE_LABELS[item.contentTags.structureType]}</span>
                          )}
                          {item.contentTags.goal && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5">{GOAL_LABELS[item.contentTags.goal]}</span>
                          )}
                          {!item.contentTags.topicType && !item.contentTags.structureType && !item.contentTags.goal && "-"}
                        </div>
                      ) : "-"}
                    </td>
                  )}
                  {colVisible("publishedAt") && (
                    <td className="px-4 py-4 text-slate-700">
                      {item.publishedAt ? formatDate(item.publishedAt) : "-"}
                    </td>
                  )}
                  {colVisible("updatedAt") && (
                    <td className="px-4 py-4 text-slate-700">
                      {item.updatedAt ? formatDate(item.updatedAt) : "-"}
                    </td>
                  )}
                  {colVisible("nextAction") && (
                    <td className="px-4 py-4">
                      <NextAction item={item} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-b-lg border border-t-0 border-slate-200 bg-white">
          <OnboardingGuide />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function statusLabel(value: ContentStatus) {
  return { draft: "待预测", predicted: "已预测", published: "已发布", retro_due: "待复盘", retro_done: "已复盘" }[value] || value;
}

function confidenceLabel(value?: ContentItem["confidence"]) {
  if (value === "low") return "低";
  if (value === "medium") return "中";
  if (value === "high") return "高";
  return "-";
}

function formatDate(iso: string) {
  try {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  } catch {
    return "-";
  }
}

function workQueueRank(item: ContentItem) {
  if (item.status === "retro_due") {
    const dueAt = item.retroDueAt ? new Date(item.retroDueAt).getTime() : 0;
    return dueAt < startOfTodayTime() ? 0 : 1;
  }
  if (item.status === "predicted") return 2;
  if (item.status === "draft") return 3;
  if (item.status === "published") return 4;
  return 5;
}

function startOfTodayTime() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today.getTime();
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

/**
 * Full retro datetime, e.g. 6/25 周三 11:56.
 * retroDueAt = publishedAt + 3 days, so the hour/minute is meaningful — it's the
 * same time of day the content was published.
 */
function formatRetroDate(iso: string) {
  try {
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${d.getMonth() + 1}/${d.getDate()} 周${WEEKDAYS[d.getDay()]} ${hh}:${mm}`;
  } catch {
    return "-";
  }
}

/**
 * Content-pool cell showing the concrete retro date plus an urgency badge.
 * Only meaningful once published; shows "已复盘" when done and "-" otherwise.
 */
function RetroTimeCell({ item }: { item: ContentItem }) {
  if (item.status === "retro_done") {
    return <span className="text-slate-400">已复盘</span>;
  }
  if (!item.retroDueAt || (item.status !== "published" && item.status !== "retro_due")) {
    return <span className="text-slate-300">-</span>;
  }

  const diffDays = Math.floor((new Date(item.retroDueAt).getTime() - startOfTodayTime()) / 86_400_000);

  let badge;
  if (item.status === "retro_due" && diffDays < 0) {
    badge = <span className="rounded bg-clay/10 px-1.5 py-0.5 text-xs text-clay">逾期 {Math.abs(diffDays)} 天</span>;
  } else if (diffDays <= 0) {
    badge = <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">今日</span>;
  } else if (diffDays === 1) {
    badge = <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-600">明天</span>;
  } else {
    badge = <span className="text-xs text-slate-500">{diffDays} 天后</span>;
  }

  return (
    <div className="flex flex-col gap-0.5">
      <span className="tabular-nums text-slate-700">{formatRetroDate(item.retroDueAt)}</span>
      {badge}
    </div>
  );
}

function NextAction({ item }: { item: ContentItem }) {
  const toast = useToast();
  const [autoRetroing, setAutoRetroing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleAutoRetro() {
    setAutoRetroing(true);
    try {
      const res = await fetch("/api/auto-retro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contentId: item.id })
      });
      const data = await res.json();
      if (res.ok) {
        const r = data.results?.[0];
        if (r?.success) {
          toast.success(`自动复盘完成：${(r.likes || 0).toLocaleString("zh-CN")} 点赞`);
          setTimeout(() => window.location.reload(), 500);
        } else {
          toast.error(r?.error || "自动复盘失败");
        }
      } else {
        toast.error(data.error || data.message || "请求失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setAutoRetroing(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm(`确定要删除“${item.title}”吗？此操作不可撤销。`);
    if (!confirmed) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/projects/default/contents/${item.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success(`已删除“${item.title}”`);
        setTimeout(() => window.location.reload(), 500);
      } else {
        const data = await res.json();
        toast.error(data.error || "删除失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setDeleting(false);
    }
  }

  if (item.status === "draft") {
    return (
      <div className="flex gap-2">
        <Link href={`/contents?newPrediction=${item.id}`}>
          <Button variant="secondary" size="sm">
            生成预测
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
        <Button variant="ghost" size="sm" onClick={handleDelete} loading={deleting} title="删除此内容">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }
  if (item.status === "predicted") {
    return (
      <div className="flex gap-2">
        <PublishDialog contentId={item.id} />
        <Button variant="ghost" size="sm" onClick={handleDelete} loading={deleting} title="删除此内容">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }
  if (item.status === "published" || item.status === "retro_due") {
    return (
      <div className="flex gap-2">
        <Link href={`/retros/${item.id}`}>
          <Button variant={item.status === "retro_due" ? "danger" : "primary"} size="sm">
            去复盘
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleAutoRetro}
          loading={autoRetroing}
          title="浏览器自动抓取抖音数据并一键复盘"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          一键复盘
        </Button>
        <Button variant="ghost" size="sm" onClick={handleDelete} loading={deleting} title="删除此内容">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }
  if (item.status === "retro_done") {
    return (
      <div className="flex gap-2">
        <Link href={`/retros/${item.id}`}>
          <Button variant="ghost" size="sm">
            查看复盘
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
        <Button variant="ghost" size="sm" onClick={handleDelete} loading={deleting} title="删除此内容">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }
  return null;
}
