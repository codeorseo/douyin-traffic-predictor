"use client";

import { useState, useTransition } from "react";
import { CalendarClock, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";

export function PublishDialog({ contentId }: { contentId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [publishedAt, setPublishedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [error, setError] = useState("");
  const [urlError, setUrlError] = useState("");
  const [urlTouched, setUrlTouched] = useState(false);
  const [pending, startTransition] = useTransition();

  function validateUrl(value: string): string {
    if (!value.trim()) return "请输入抖音链接";
    if (!value.startsWith("http")) return "链接必须以 http 开头";
    return "";
  }

  function handleUrlBlur() {
    setUrlTouched(true);
    setUrlError(validateUrl(url));
  }

  function handleUrlChange(value: string) {
    setUrl(value);
    if (urlTouched) setUrlError(validateUrl(value));
  }

  const isValid = !validateUrl(url) && publishedAt;

  async function submit() {
    setUrlTouched(true);
    const urlErr = validateUrl(url);
    setUrlError(urlErr);
    if (urlErr) return;

    setError("");
    const res = await fetch("/api/projects/default/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contentId, url, publishedAt })
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "登记发布失败。");
      toast.error(data.error || "登记发布失败。");
      return;
    }
    setOpen(false);
    toast.success("发布已登记。");
    startTransition(() => router.refresh());
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} variant="primary">
        <Send className="h-4 w-4" />
        登记发布
      </Button>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/35 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-soft">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-tide" />
              <h2 className="text-lg font-semibold">登记发布</h2>
            </div>
            <div className="mt-5 space-y-4">
              <FormField label="抖音链接" required error={urlTouched ? urlError : undefined}>
                <Input
                  placeholder="https://..."
                  value={url}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  onBlur={handleUrlBlur}
                  error={urlTouched && !!urlError}
                />
              </FormField>
              <FormField label="发布时间" required>
                <Input
                  type="datetime-local"
                  value={publishedAt}
                  onChange={(e) => setPublishedAt(e.target.value)}
                />
              </FormField>
              <p className="rounded-md bg-paper p-3 text-sm text-slate-700">复盘时间会默认设置为发布后 T+3。</p>
              {error ? <p className="text-sm text-clay">{error}</p> : null}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button variant="primary" loading={pending} disabled={!isValid} onClick={submit}>
                确认登记
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
