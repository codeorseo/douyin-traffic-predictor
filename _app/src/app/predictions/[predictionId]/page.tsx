import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/content/status-badge";
import { Badge } from "@/components/ui/badge";
import { PublishDialog } from "@/components/publish/publish-dialog";
import { DouyinFitBars } from "@/components/platform-fit/douyin-fit-bars";
import { FactorScoreGrid } from "@/components/prediction/factor-score-grid";
import { CenterShiftCallout } from "@/components/prediction/center-shift-callout";
import { ImmutablePredictionPanel } from "@/components/prediction/immutable-prediction-panel";
import { ContentTagsEditor } from "@/components/content/content-tags-editor";
import { PostingTimeEditor } from "@/components/content/posting-time-editor";
import { Button } from "@/components/ui/button";
import { Timeline, type TimelineStage } from "@/components/ui/timeline";
import { getContent, getPrediction, listPredictionVersions } from "@/lib/server/cheat-file-adapter";
import { POSTING_TIME_LABELS } from "@/lib/domain/types";
import type { PostingTime } from "@/lib/domain/types";

export default async function PredictionPage({ params }: { params: { predictionId: string } }) {
  const content = await getContent(params.predictionId);
  const prediction = await getPrediction(params.predictionId);
  const versions = await listPredictionVersions(params.predictionId);
  if (!content || !prediction) notFound();

  // 状态推断：status 为 published/retro_due/retro_done 时发布一定已完成
  const isPublished =
    content.publishUrl ||
    content.status === "published" ||
    content.status === "retro_due" ||
    content.status === "retro_done";
  const isRetroed = !!content.retroPath;

  const stages: TimelineStage[] = [
    {
      id: "predict",
      label: "预测",
      status: "done",
      timestamp: "已完成"
    },
    {
      id: "publish",
      label: "发布",
      status: isPublished
        ? "done"
        : content.status === "predicted"
          ? "current"
          : "pending",
      timestamp: isPublished ? "已登记" : undefined
    },
    {
      id: "retro",
      label: "复盘",
      status: isRetroed
        ? "done"
        : isPublished
          ? "current"
          : "pending",
      timestamp: isRetroed ? "已复盘" : undefined,
      action:
        isPublished && !isRetroed
          ? { label: "开始复盘", href: `/retros/${content.id}` }
          : undefined
    },
    {
      id: "observe",
      label: "观察",
      status: isRetroed ? "current" : "pending",
      timestamp: isRetroed ? "待观察" : undefined
    }
  ];

  return (
    <div className="space-y-6">
      <Link href="/contents" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-ink">
        <ArrowLeft className="h-4 w-4" />
        内容池
      </Link>

      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">{content.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <Badge tone="slate">抖音 · 短视频</Badge>
              <StatusBadge status={content.status} />
              <Badge tone="slate">已锁定</Badge>
              {prediction.data?.qualityGrade && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  prediction.data.qualityGrade === "A" ? "bg-emerald-50 text-emerald-700" :
                  prediction.data.qualityGrade === "B" ? "bg-blue-50 text-blue-700" :
                  prediction.data.qualityGrade === "C" ? "bg-amber-50 text-amber-700" :
                  "bg-red-50 text-red-700"
                }`}>
                  质量 {prediction.data.qualityGrade}
                </span>
              )}
            </div>
          </div>
          <div className="flex gap-3">
            {content.status === "predicted" ? (
              <>
                <Link href={`/contents?newPrediction=${content.id}&append=true`}>
                  <Button variant="secondary">追加新版预测</Button>
                </Link>
                <PublishDialog contentId={content.id} />
              </>
            ) : null}
            {content.status === "published" || content.status === "retro_due" ? (
              <Link href={`/retros/${content.id}`}>
                <Button variant="primary">开始复盘</Button>
              </Link>
            ) : null}
          </div>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <div className="rounded-md bg-paper p-4">
            <div className="text-xs text-slate-500">预测区间</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{content.predictedBucket || "-"}</div>
          </div>
          <div className="rounded-md bg-paper p-4">
            <div className="text-xs text-slate-500">中枢估计</div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{content.predictedCenter || "-"}</div>
          </div>
          <div className="rounded-md bg-paper p-4">
            <div className="text-xs text-slate-500">信心</div>
            <div className="mt-1 text-xl font-semibold">{confidenceLabel(content.confidence)}</div>
          </div>
        </div>
      </section>

      {/* Immutable prediction assumptions (title / hashtags). Posting time
          is mutable and lives in its own editor below. */}
      {prediction.data?.extraInputs && (
        prediction.data.extraInputs.title ||
        prediction.data.extraInputs.hashtags?.length
      ) ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-700">预测假设（已锁定）</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {prediction.data.extraInputs.title && (
              <div className="rounded-md bg-paper p-3">
                <div className="text-xs text-slate-500">计划标题</div>
                <div className="mt-1 text-sm font-medium">{prediction.data.extraInputs.title}</div>
              </div>
            )}
            {prediction.data.extraInputs.hashtags && prediction.data.extraInputs.hashtags.length > 0 && (
              <div className="rounded-md bg-paper p-3">
                <div className="text-xs text-slate-500">话题词</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {prediction.data.extraInputs.hashtags.map((tag) => (
                    <span key={tag} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">#{tag}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* Mutable posting time — separate from the immutable assumptions above */}
      <PostingTimeEditor
        contentId={content.id}
        initialPostingTime={content.postingTime ?? prediction.data?.extraInputs?.postingTime}
      />

      {/* Unevaluated factors warning */}
      {prediction.data?.unevaluatedFactors && prediction.data.unevaluatedFactors.length > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-medium">以下因素显著影响实际点赞/播放但未纳入评分：</span>
            <span className="ml-1">{prediction.data.unevaluatedFactors.join("、")}</span>
          </div>
        </div>
      )}

      {/* Model source info */}
      {prediction.data?.notes?.length ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-5 py-3 text-sm text-slate-600">
          <span className="font-medium text-slate-700">
            模型：{prediction.data.modelMode === "p0_mock" ? "启发式规则（P0）" :
                   prediction.data.modelMode === "multi_factor" ? "多因素融合" :
                   prediction.data.modelMode === "multi_factor_degraded" ? "多因素融合（部分降级）" :
                   prediction.data.modelMode}
          </span>
          {prediction.data.notes.map((note, i) => (
            <span key={i} className="text-xs text-slate-500">· {note}</span>
          ))}
        </div>
      ) : null}

      {prediction.data?.rationales?.length ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">预测依据</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {prediction.data.rationales.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-tide" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {prediction.data?.factorScores ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-4 font-semibold">多因素评分详情</h2>
          <FactorScoreGrid factorScores={prediction.data.factorScores} readOnly />
        </section>
      ) : null}

      {prediction.data?.platformFit ? <DouyinFitBars fit={prediction.data.platformFit} /> : null}

      <ContentTagsEditor contentId={content.id} initialTags={content.contentTags} />

      {/* Calibration & Rules section */}
      {prediction.data?.calibrationApplied ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">校准与规则</h2>
          <p className="mt-1 text-xs text-slate-500">
            这些规则来自团队历史复盘，用于校准本账号判断，不代表平台内部算法权重。
          </p>
          {prediction.data.calibrationApplied.centerShift && (
            <CenterShiftCallout
              shift={prediction.data.calibrationApplied.centerShift}
              sampleSize={prediction.data.calibrationApplied.sampleSize}
              medianDeviationPct={prediction.data.calibrationApplied.medianDeviationPct}
            />
          )}
          {prediction.data.calibrationApplied.appliedRules.length > 0 ? (
            <div className="mt-3 space-y-2">
              {prediction.data.calibrationApplied.appliedRules.map((rule, idx) => (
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
            <p className="mt-3 text-sm text-slate-600">
              已基于 {prediction.data.calibrationApplied.sampleSize} 条历史复盘进行校准（命中率 {(prediction.data.calibrationApplied.bucketHitRate * 100).toFixed(0)}%，平均偏差 {prediction.data.calibrationApplied.avgDeviationPct > 0 ? "+" : ""}{prediction.data.calibrationApplied.avgDeviationPct.toFixed(1)}%）。
            </p>
          )}
        </section>
      ) : null}

      <ImmutablePredictionPanel markdown={prediction.markdown} />

      {/* Version list */}
      {versions.length > 1 ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">预测版本</h2>
          <p className="mt-1 text-xs text-slate-500">
            所有版本保留用于审计，复盘默认使用最新版本。
          </p>
          <div className="mt-3 space-y-2">
            {versions.map((v) => (
              <div
                key={v.version}
                className={`flex items-center justify-between rounded-md p-3 text-sm ${
                  v.version === versions.length
                    ? "border border-tide/30 bg-tide/5"
                    : "bg-paper"
                }`}
              >
                <div>
                  <span className="font-medium">v{v.version}</span>
                  {v.version === versions.length && (
                    <span className="ml-2 rounded bg-tide/10 px-1.5 py-0.5 text-xs text-tide">当前有效</span>
                  )}
                  {v.data && (
                    <span className="ml-3 text-slate-500">
                      {v.data.predictedBucket} · 中枢 {v.data.predictedCenter?.toLocaleString("zh-CN")}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400">
                  {v.data?.confirmedAt ? new Date(v.data.confirmedAt).toLocaleDateString("zh-CN") : ""}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <Timeline stages={stages} />
    </div>
  );
}

function confidenceLabel(value?: string) {
  if (value === "low") return "低";
  if (value === "medium") return "中";
  if (value === "high") return "高";
  return "-";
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
