import type { ContentStatus } from "@/lib/domain/types";
import { Badge } from "@/components/ui/badge";

const labels: Record<ContentStatus, string> = {
  draft: "待预测",
  predicted: "已预测",
  published: "已发布",
  retro_due: "待复盘",
  retro_done: "已复盘"
};

export function StatusBadge({ status }: { status: ContentStatus }) {
  const tone =
    status === "retro_done"
      ? "green"
      : status === "retro_due"
        ? "red"
        : status === "published"
          ? "amber"
          : status === "predicted"
            ? "blue"
            : "slate";
  return <Badge tone={tone}>{labels[status]}</Badge>;
}
