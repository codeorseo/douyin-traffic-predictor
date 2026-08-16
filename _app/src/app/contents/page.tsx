import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { ContentTableClient } from "@/components/content/content-table-client";
import { P0LoopMetrics } from "@/components/metrics/p0-loop-metrics";
import { Button } from "@/components/ui/button";
import { getProject, listContents } from "@/lib/server/cheat-file-adapter";

export default async function ContentsPage({
  searchParams
}: {
  searchParams: { status?: string };
}) {
  const project = await getProject();
  const contents = await listContents(project.rootPath);
  const dueCount = contents.filter((item) => item.status === "retro_due").length;
  const needsPredictionCount = contents.filter((item) => item.status === "draft").length;
  const readyToPublishCount = contents.filter((item) => item.status === "predicted").length;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const overdueCount = contents.filter(
    (item) =>
      item.status === "retro_due" &&
      item.retroDueAt &&
      new Date(item.retroDueAt).getTime() < startOfToday.getTime()
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">我的内容</h1>
          <p className="mt-2 text-sm text-slate-600">{`每条内容从"预测"开始，到"复盘"结束。`}</p>
        </div>
      </div>
      {dueCount ? (
        <div className="relative flex items-center gap-4 overflow-hidden rounded-lg border border-amber-300 bg-amber-50 p-4">
          <div className="absolute inset-y-0 left-0 w-1 bg-warning animate-pulse" />
          <AlertTriangle className="h-5 w-5 shrink-0 text-warning" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-900">
              有 <span className="text-lg font-bold">{dueCount}</span> 条内容已到复盘时间，建议优先处理。
            </p>
          </div>
          <Link href="/contents?status=retro_due">
            <Button variant="secondary" size="sm">
              立即处理
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      ) : null}
      <P0LoopMetrics contents={contents} />
      <div className="grid gap-3 md:grid-cols-4">
        <WorkQueueCard label="待预测" value={needsPredictionCount} href="/contents?status=draft" />
        <WorkQueueCard label="已预测·待发布" value={readyToPublishCount} href="/contents?status=predicted" />
        <WorkQueueCard label="今日待复盘" value={dueCount - overdueCount} href="/contents?status=retro_due" />
        <WorkQueueCard label="已逾期 ⚠️" value={overdueCount} href="/contents?status=retro_due" tone="danger" />
      </div>
      <ContentTableClient contents={contents} activeStatus={searchParams.status || "all"} />
    </div>
  );
}

function WorkQueueCard({
  label,
  value,
  href,
  tone = "default"
}: {
  label: string;
  value: number;
  href: string;
  tone?: "default" | "danger";
}) {
  return (
    <Link
      href={href}
      className={`rounded-lg border bg-white p-4 transition hover:border-slate-300 ${
        tone === "danger" && value > 0 ? "border-clay/40" : "border-slate-200"
      }`}
    >
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${tone === "danger" && value > 0 ? "text-clay" : "text-ink"}`}>
        {value}
      </div>
    </Link>
  );
}
