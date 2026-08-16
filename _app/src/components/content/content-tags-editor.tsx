"use client";

import { useState, useTransition } from "react";
import type { ContentTags, ContentTopicType, ContentStructureType, ContentGoal } from "@/lib/domain/types";
import {
  TOPIC_TYPE_LABELS,
  STRUCTURE_TYPE_LABELS,
  GOAL_LABELS
} from "@/lib/domain/types";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

type Props = {
  contentId: string;
  initialTags?: ContentTags;
};

const TOPIC_OPTIONS: ContentTopicType[] = ["tutorial", "review", "opinion", "case", "list", "controversy"];
const STRUCTURE_OPTIONS: ContentStructureType[] = ["result_first", "pain_point", "contrast", "story", "step_by_step"];
const GOAL_OPTIONS: ContentGoal[] = ["growth", "conversion", "interaction", "brand", "education"];

export function ContentTagsEditor({ contentId, initialTags }: Props) {
  const toast = useToast();
  const [tags, setTags] = useState<ContentTags>(initialTags || {});
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  function updateTag<K extends keyof ContentTags>(key: K, value: ContentTags[K]) {
    const updated = { ...tags, [key]: value };
    setTags(updated);
    setSaved(false);
  }

  function save() {
    startTransition(async () => {
      try {
        const res = await fetch(`/api/projects/default/contents/${contentId}/tags`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tags })
        });
        if (!res.ok) {
          const data = await res.json();
          toast.error(data.error || "标签保存失败。");
          return;
        }
        setSaved(true);
        toast.success("标签已保存。");
      } catch {
        toast.error("网络请求失败。");
      }
    });
  }

  const hasChanges = JSON.stringify(tags) !== JSON.stringify(initialTags || {}) && !saved;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">内容标签</h2>
        <Button
          variant={hasChanges ? "primary" : "secondary"}
          size="sm"
          loading={pending}
          disabled={!hasChanges && !pending}
          onClick={save}
        >
          {saved ? "已保存" : "保存标签"}
        </Button>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        标签存入本地状态文件，不写入预测文档。用于后续按类型统计命中率和偏差。
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {/* Topic Type */}
        <div>
          <label className="block text-sm font-medium text-slate-700">主题类型</label>
          <select
            className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            value={tags.topicType || ""}
            onChange={(e) => updateTag("topicType", (e.target.value || undefined) as ContentTopicType | undefined)}
          >
            <option value="">未设置</option>
            {TOPIC_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{TOPIC_TYPE_LABELS[opt]}</option>
            ))}
          </select>
        </div>

        {/* Structure Type */}
        <div>
          <label className="block text-sm font-medium text-slate-700">结构类型</label>
          <select
            className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            value={tags.structureType || ""}
            onChange={(e) => updateTag("structureType", (e.target.value || undefined) as ContentStructureType | undefined)}
          >
            <option value="">未设置</option>
            {STRUCTURE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{STRUCTURE_TYPE_LABELS[opt]}</option>
            ))}
          </select>
        </div>

        {/* Goal */}
        <div>
          <label className="block text-sm font-medium text-slate-700">内容目标</label>
          <select
            className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            value={tags.goal || ""}
            onChange={(e) => updateTag("goal", (e.target.value || undefined) as ContentGoal | undefined)}
          >
            <option value="">未设置</option>
            {GOAL_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{GOAL_LABELS[opt]}</option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
