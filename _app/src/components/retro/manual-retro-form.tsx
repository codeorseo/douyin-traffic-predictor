"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ContentItem, RetroDraft } from "@/lib/domain/types";
import type { RetroFeedback } from "@/lib/server/retro-feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import { RetroFeedbackCard } from "@/components/retro/retro-feedback-card";
import { AlertCircle, Info, ArrowRight, ArrowLeft } from "lucide-react";

type FormState = {
  url: string;
  views: string;
  likes: string;
  comments: string;
  shares: string;
  saves: string;
  followersGained: string;
  topComments: string;
  subjectiveNote: string;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const REQUIRED_FIELDS: Array<keyof FormState> = [
  "url",
  "likes",
  "comments",
  "topComments"
];

function validateField(key: keyof FormState, value: string): string {
  switch (key) {
    case "url":
      if (!value.trim()) return "请输入链接";
      if (!value.startsWith("http")) return "链接必须以 http 开头";
      return "";
    case "likes":
    case "comments":
      if (!value.trim()) return `请输入${key === "likes" ? "点赞数" : "评论数"}`;
      if (!/^\d+$/.test(value) || Number(value) <= 0) return "请输入正整数";
      return "";
    case "views":
    case "shares":
    case "saves":
      if (value && (!/^\d+$/.test(value) || Number(value) <= 0)) return "请输入正整数";
      return "";
    case "followersGained":
      if (value && !/^-?\d+$/.test(value)) return "请输入整数";
      return "";
    case "topComments":
      if (value.split(/\r?\n/).filter(Boolean).length < 3)
        return "请输入至少 3 条代表性评论（每行一条）";
      return "";
    case "subjectiveNote":
      if (value.length > 200) return "主观判断不超过 200 字";
      return "";
    default:
      return "";
  }
}

export function ManualRetroForm({ content }: { content: ContentItem }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState<FormState>({
    url: content.publishUrl || "",
    views: "",
    likes: "",
    comments: "",
    shares: "",
    saves: "",
    followersGained: "",
    topComments: "",
    subjectiveNote: ""
  });
  const [draft, setDraft] = useState<RetroDraft | null>(null);
  const [feedback, setFeedback] = useState<RetroFeedback | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [pasteText, setPasteText] = useState("");
  const [pending, startTransition] = useTransition();

  function setField(key: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    if (touched[key]) {
      const err = validateField(key, value);
      setErrors((prev) => ({ ...prev, [key]: err }));
    }
  }

  function handleBlur(key: keyof FormState) {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const err = validateField(key, form[key]);
    setErrors((prev) => ({ ...prev, [key]: err }));
  }

  const isFormValid = useMemo(() => {
    return REQUIRED_FIELDS.every((key) => !validateField(key, form[key]));
  }, [form]);

  function payload() {
    return {
      contentId: content.id,
      url: form.url,
      likes: Number(form.likes),
      comments: Number(form.comments),
      views: form.views ? Number(form.views) : undefined,
      shares: form.shares ? Number(form.shares) : undefined,
      saves: form.saves ? Number(form.saves) : undefined,
      followersGained: form.followersGained ? Number(form.followersGained) : undefined,
      topComments: form.topComments.split(/\r?\n/).filter(Boolean),
      subjectiveNote: form.subjectiveNote || undefined
    };
  }

  function applyPastedMetrics() {
    const parsed = parseMetricsPaste(pasteText);
    if (!Object.keys(parsed).length) {
      toast.error("没有识别到播放、点赞、评论等数据。");
      return;
    }
    setForm((current) => ({
      ...current,
      ...Object.fromEntries(
        Object.entries(parsed).map(([key, value]) => [key, String(value)])
      )
    }));
    toast.success("已从粘贴内容填入可识别的数据。");
  }

  async function generate() {
    const allTouched: Partial<Record<keyof FormState, boolean>> = {};
    const allErrors: FormErrors = {};
    for (const key of REQUIRED_FIELDS) {
      allTouched[key] = true;
      allErrors[key] = validateField(key, form[key]);
    }
    setTouched((prev) => ({ ...prev, ...allTouched }));
    setErrors((prev) => ({ ...prev, ...allErrors }));

    if (!isFormValid) return;

    setError("");
    const res = await fetch("/api/projects/default/retros/draft", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload())
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "生成复盘草稿失败。");
      toast.error(data.error || "生成复盘草稿失败。");
      return;
    }
    setDraft(data.draft);
    toast.info("复盘草稿已生成，请检查后确认。");
  }

  async function confirm() {
    if (!draft) return;
    setError("");
    const res = await fetch("/api/projects/default/retros/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ draft })
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "确认复盘失败。");
      toast.error(data.error || "确认复盘失败。");
      return;
    }
    if (data.feedback) setFeedback(data.feedback as RetroFeedback);
    setConfirmed(true);
    toast.success("复盘已写入。");
  }

  // Show feedback view after successful confirmation
  if (confirmed) {
    return (
      <div className="space-y-6">
        {feedback ? (
          <RetroFeedbackCard feedback={feedback} />
        ) : (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800">
            复盘已成功写入！
          </div>
        )}
        <div className="flex items-center gap-3">
          <Link href="/contents?status=retro_done">
            <Button variant="primary">
              返回内容池
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href={`/predictions/${content.id}`}>
            <Button variant="ghost">
              <ArrowLeft className="h-4 w-4" />
              查看预测详情
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold">录入实绩数据</h2>
        <p className="mt-1 text-sm text-slate-600">填这几个数就够了，自动抓数 P0 先不做。</p>
        <div className="mt-5 rounded-lg border border-dashed border-slate-300 bg-paper p-4">
          <FormField label="粘贴数据自动填入" hint={'支持“点赞 8234 / 收藏 980 / 评论 421”等格式'}>
            <Textarea
              className="min-h-20 bg-white"
              placeholder={"点赞 8234\n收藏 980\n评论 421\n转发 302\n播放 12.3万"}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
          </FormField>
          <div className="mt-3 flex justify-end">
            <Button variant="secondary" size="sm" disabled={!pasteText.trim()} onClick={applyPastedMetrics}>
              识别并填入
            </Button>
          </div>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <FormField
            label="链接"
            required
            error={touched.url ? errors.url : undefined}
            className="md:col-span-2"
          >
            <Input
              placeholder="https://..."
              value={form.url}
              onChange={(e) => setField("url", e.target.value)}
              onBlur={() => handleBlur("url")}
              error={!!touched.url && !!errors.url}
            />
          </FormField>
          <FormField label="点赞数" required hint="主指标，公域可见" error={touched.likes ? errors.likes : undefined}>
            <Input
              inputMode="numeric"
              value={form.likes}
              onChange={(e) => setField("likes", e.target.value)}
              onBlur={() => handleBlur("likes")}
              error={!!touched.likes && !!errors.likes}
            />
          </FormField>
          <FormField label="收藏数" hint="工具类内容重点看" error={touched.saves ? errors.saves : undefined}>
            <Input
              inputMode="numeric"
              value={form.saves}
              onChange={(e) => setField("saves", e.target.value)}
              onBlur={() => handleBlur("saves")}
              error={!!touched.saves && !!errors.saves}
            />
          </FormField>
          <FormField label="评论数" required error={touched.comments ? errors.comments : undefined}>
            <Input
              inputMode="numeric"
              value={form.comments}
              onChange={(e) => setField("comments", e.target.value)}
              onBlur={() => handleBlur("comments")}
              error={!!touched.comments && !!errors.comments}
            />
          </FormField>
          <FormField label="转发数" error={touched.shares ? errors.shares : undefined}>
            <Input
              inputMode="numeric"
              value={form.shares}
              onChange={(e) => setField("shares", e.target.value)}
              onBlur={() => handleBlur("shares")}
              error={!!touched.shares && !!errors.shares}
            />
          </FormField>
          <FormField label="播放量" hint="可选，仅自己后台可见" error={touched.views ? errors.views : undefined}>
            <Input
              inputMode="numeric"
              value={form.views}
              onChange={(e) => setField("views", e.target.value)}
              onBlur={() => handleBlur("views")}
              error={!!touched.views && !!errors.views}
            />
          </FormField>
          <FormField label="关注增长" error={touched.followersGained ? errors.followersGained : undefined}>
            <Input
              inputMode="numeric"
              value={form.followersGained}
              onChange={(e) => setField("followersGained", e.target.value)}
              onBlur={() => handleBlur("followersGained")}
              error={!!touched.followersGained && !!errors.followersGained}
            />
          </FormField>
          <FormField
            label="代表性评论"
            required
            error={touched.topComments ? errors.topComments : undefined}
            hint="每条一行，至少 3 条"
            className="md:col-span-2"
          >
            <Textarea
              className="min-h-32"
              placeholder={"这条讲得真好，收藏了\n我觉得这个观点不对\n@朋友来看，这个店我上次去过"}
              value={form.topComments}
              onChange={(e) => setField("topComments", e.target.value)}
              onBlur={() => handleBlur("topComments")}
              error={!!touched.topComments && !!errors.topComments}
            />
          </FormField>
          <FormField
            label="一句话主观判断"
            error={touched.subjectiveNote ? errors.subjectiveNote : undefined}
            hint={`${form.subjectiveNote.length}/200`}
            className="md:col-span-2"
          >
            <Textarea
              className="min-h-20"
              value={form.subjectiveNote}
              onChange={(e) => setField("subjectiveNote", e.target.value)}
              onBlur={() => handleBlur("subjectiveNote")}
              error={!!touched.subjectiveNote && !!errors.subjectiveNote}
            />
          </FormField>
        </div>
        {error ? <p className="mt-4 text-sm text-clay">{error}</p> : null}
        <div className="mt-6 flex justify-end">
          <Button variant="primary" loading={pending} disabled={!isFormValid} onClick={generate}>
            生成复盘结论
          </Button>
        </div>
      </section>

      <aside className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold">偏差结论</h2>
        {draft ? (
          <div className="mt-4 space-y-4 text-sm">
            {/* Data quality warnings */}
            {draft.validationWarnings && draft.validationWarnings.length > 0 && (
              <div className="space-y-2">
                {draft.validationWarnings.map((w, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-2 rounded-md p-3 text-xs ${
                      w.severity === "warn"
                        ? "bg-amber-50 border border-amber-200 text-amber-800"
                        : "bg-blue-50 border border-blue-200 text-blue-800"
                    }`}
                  >
                    {w.severity === "warn" ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{w.message}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-md bg-paper p-4">
              <div>预测：{draft.predictedBucket || "未知"} / 中枢 {draft.predictedCenter || "-"}</div>
              <div>实绩：{draft.actualBucket} / {draft.metrics.likes.toLocaleString()} 点赞{draft.metrics.saves != null ? ` · ${draft.metrics.saves.toLocaleString()} 收藏` : ""}</div>
              <div>
                预测区间命中：{draft.bucketHit == null ? "未知" : draft.bucketHit ? (
                  <span className="text-emerald-600 font-medium">是</span>
                ) : (
                  <span className="text-clay font-medium">否</span>
                )}
              </div>
              <div>
                中枢偏差：{draft.deviationPct == null ? "未知" : (
                  <span className={Math.abs(draft.deviationPct) > 300 ? "text-clay font-medium" : ""}>
                    {draft.deviationPct > 0 ? "+" : ""}{draft.deviationPct}%
                  </span>
                )}
              </div>
              <div>
                方向判断：
                {draft.direction === "hit" && <span className="text-emerald-600 font-medium">命中</span>}
                {draft.direction === "overestimated" && <span className="text-clay font-medium">高估</span>}
                {draft.direction === "underestimated" && <span className="text-amber-600 font-medium">低估</span>}
                {draft.direction === "unknown" && "未知"}
              </div>
            </div>

            {/* Editable verified / overturned */}
            {draft.verified.length > 0 && (
              <div>
                <h3 className="font-semibold text-emerald-700">已验证的判断</h3>
                <ul className="mt-1 space-y-1">
                  {draft.verified.map((item, i) => (
                    <li key={i} className="text-xs text-slate-600">• {item}</li>
                  ))}
                </ul>
              </div>
            )}
            {draft.overturned.length > 0 && (
              <div>
                <h3 className="font-semibold text-clay">被推翻的判断</h3>
                <ul className="mt-1 space-y-1">
                  {draft.overturned.map((item, i) => (
                    <li key={i} className="text-xs text-slate-600">• {item}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Editable observations */}
            <div>
              <h3 className="font-semibold">观察候选</h3>
              <ul className="mt-2 space-y-2">
                {draft.observations.map((item, idx) => (
                  <li key={item.id} className="rounded-md border border-slate-200 p-3">
                    <input
                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-medium bg-white"
                      value={item.title}
                      onChange={(e) => {
                        const updated = [...draft.observations];
                        updated[idx] = { ...updated[idx], title: e.target.value };
                        setDraft({ ...draft, observations: updated });
                      }}
                    />
                    <input
                      className="mt-1.5 w-full rounded border border-slate-200 px-2 py-1 text-xs text-slate-500 bg-white"
                      value={item.evidence}
                      onChange={(e) => {
                        const updated = [...draft.observations];
                        updated[idx] = { ...updated[idx], evidence: e.target.value };
                        setDraft({ ...draft, observations: updated });
                      }}
                    />
                  </li>
                ))}
              </ul>
            </div>

            <Button variant="primary" className="w-full" loading={pending} onClick={confirm}>
              确认复盘并写入
            </Button>
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-600">填写左侧表单后，这里会显示预测区间命中、中枢偏差和观察候选。</p>
        )}
      </aside>
    </div>
  );
}

function parseMetricsPaste(text: string): Partial<Pick<FormState, "views" | "likes" | "comments" | "shares" | "saves" | "followersGained">> {
  const normalized = text
    .replace(/播放量|播放|浏览量|浏览|观看量|观看/g, "\nviews ")
    .replace(/点赞数|点赞|赞/g, "\nlikes ")
    .replace(/评论数|评论/g, "\ncomments ")
    .replace(/转发数|转发|分享数|分享/g, "\nshares ")
    .replace(/收藏数|收藏/g, "\nsaves ")
    .replace(/涨粉|关注增长|新增关注|粉丝增长/g, "\nfollowersGained ");
  const result: Partial<Pick<FormState, "views" | "likes" | "comments" | "shares" | "saves" | "followersGained">> = {};
  const keys = ["views", "likes", "comments", "shares", "saves", "followersGained"] as const;

  for (const key of keys) {
    const match = normalized.match(new RegExp(`${key}\\s*[:：]?\\s*(-?[\\d,.]+\\s*[万亿wW]?)`));
    if (!match) continue;
    const value = parseChineseNumber(match[1]);
    if (Number.isFinite(value)) result[key] = String(value);
  }

  return result;
}

function parseChineseNumber(raw: string) {
  const value = raw.replace(/,/g, "").replace(/\s/g, "");
  const num = Number.parseFloat(value.replace(/[万亿wW]/g, ""));
  if (!Number.isFinite(num)) return 0;
  if (/[亿]/.test(value)) return Math.round(num * 100_000_000);
  if (/[万wW]/.test(value)) return Math.round(num * 10_000);
  return Math.round(num);
}
