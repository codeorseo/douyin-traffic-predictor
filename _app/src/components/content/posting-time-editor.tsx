"use client";

import { useState, useTransition } from "react";
import type { PostingTime } from "@/lib/domain/types";
import { POSTING_TIME_LABELS } from "@/lib/domain/types";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

type Props = {
  contentId: string;
  initialPostingTime?: PostingTime;
};

const OPTIONS: PostingTime[] = ["morning", "noon", "evening", "night"];

export function PostingTimeEditor({ contentId, initialPostingTime }: Props) {
  const toast = useToast();
  const [value, setValue] = useState<PostingTime | "">(initialPostingTime || "");
  const [savedValue, setSavedValue] = useState<PostingTime | "">(initialPostingTime || "");
  const [pending, startTransition] = useTransition();

  const hasChanges = value !== savedValue;

  function save() {
    startTransition(async () => {
      try {
        const res = await fetch(`/api/projects/default/contents/${contentId}/posting-time`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ postingTime: value || null }),
        });
        if (!res.ok) {
          const data = await res.json();
          toast.error(data.error || "保存失败。");
          return;
        }
        setSavedValue(value);
        toast.success(value ? "发布时段已更新。" : "发布时段已清空。");
      } catch {
        toast.error("网络请求失败。");
      }
    });
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">预计发布时段</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            预测假设，可随时调整或清空。发布后建议改成实际发出去的时段。
          </p>
        </div>
        {hasChanges && (
          <Button variant="primary" size="sm" loading={pending} onClick={save}>
            保存
          </Button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setValue("")}
          className={`rounded-md border px-3 py-1.5 text-sm transition ${
            value === ""
              ? "border-ink bg-ink text-white"
              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
          }`}
        >
          未指定
        </button>
        {OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => setValue(opt)}
            className={`rounded-md border px-3 py-1.5 text-sm transition ${
              value === opt
                ? "border-tide bg-tide/10 text-tide"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            {POSTING_TIME_LABELS[opt]}
          </button>
        ))}
      </div>
    </section>
  );
}
