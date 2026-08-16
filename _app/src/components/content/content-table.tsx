import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import type { ContentItem, ContentStatus } from "@/lib/domain/types";
import { StatusBadge } from "@/components/content/status-badge";
import { DeviationIndicator } from "@/components/content/deviation-indicator";
import { PublishDialog } from "@/components/publish/publish-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

const statusFilters: Array<{ value: "all" | ContentStatus; label: string }> = [
  { value: "all", label: "全部" },
  { value: "draft", label: "待预测" },
  { value: "predicted", label: "已预测" },
  { value: "published", label: "已发布" },
  { value: "retro_due", label: "待复盘" },
  { value: "retro_done", label: "已复盘" }
];

export function ContentTable({
  contents,
  activeStatus
}: {
  contents: ContentItem[];
  activeStatus: string;
}) {
  const filtered =
    activeStatus && activeStatus !== "all"
      ? contents.filter((item) => item.status === activeStatus)
      : contents;

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 p-4">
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
      </div>
      {filtered.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                <th className="px-4 py-3 font-medium">标题</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">预测区间</th>
                <th className="px-4 py-3 font-medium">偏差</th>
                <th className="px-4 py-3 font-medium">信心</th>
                <th className="px-4 py-3 font-medium">下一步</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0">
                  <td className="max-w-[320px] px-4 py-4">
                    <Link
                      className="font-medium text-ink hover:text-tide"
                      href={item.predictionPath ? `/predictions/${item.id}` : "/contents"}
                    >
                      {item.title}
                    </Link>
                    <div className="mt-1 truncate text-xs text-slate-500">{item.id}</div>
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="px-4 py-4 text-slate-700">{item.predictedBucket || "-"}</td>
                  <td className="px-4 py-4">
                    <DeviationIndicator value={item.deviationPct} />
                  </td>
                  <td className="px-4 py-4 text-slate-700">{confidenceLabel(item.confidence)}</td>
                  <td className="px-4 py-4">
                    <NextAction item={item} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="还没有任何内容"
          description="上传第一篇脚本，开始你的第一次预测。"
          action={{ label: "新建预测", href: "/contents?newPrediction=new" }}
        />
      )}
    </div>
  );
}

function confidenceLabel(value?: ContentItem["confidence"]) {
  if (value === "low") return "低";
  if (value === "medium") return "中";
  if (value === "high") return "高";
  return "-";
}

function NextAction({ item }: { item: ContentItem }) {
  if (item.status === "draft") {
    return (
      <Link href={`/contents?newPrediction=${item.id}`}>
        <Button variant="secondary" size="sm">
          生成预测
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </Link>
    );
  }
  if (item.status === "predicted") {
    return <PublishDialog contentId={item.id} />;
  }
  if (item.status === "published" || item.status === "retro_due") {
    return (
      <Link href={`/retros/${item.id}`}>
        <Button variant={item.status === "retro_due" ? "danger" : "primary"} size="sm">
          去复盘
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </Link>
    );
  }
  if (item.status === "retro_done") {
    return (
      <Link href={`/retros/${item.id}`}>
        <Button variant="ghost" size="sm">
          查看复盘
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </Link>
    );
  }
  return null;
}
