import Link from "next/link";
import { Lock, CheckCircle2, XCircle, ExternalLink } from "lucide-react";
import type { RetroDraft } from "@/lib/domain/types";

const DIRECTION_LABEL: Record<RetroDraft["direction"], string> = {
  hit: "命中",
  overestimated: "高估",
  underestimated: "低估",
  unknown: "未知"
};

const DIRECTION_TONE: Record<RetroDraft["direction"], string> = {
  hit: "text-emerald-600",
  overestimated: "text-clay",
  underestimated: "text-amber-600",
  unknown: "text-slate-500"
};

export function RetroReadonlyView({ retro }: { retro: RetroDraft }) {
  const { metrics } = retro;
  const hit = retro.bucketHit;
  const deviation = retro.deviationPct;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <div>
          <p className="font-medium text-ink">复盘已锁定</p>
          <p className="mt-0.5 text-xs text-slate-600">
            为保护审计记录，复盘文件不可修改。如需重新评估，请先 <Link href={`/predictions/${retro.contentId}`} className="text-tide hover:underline">追加新版预测</Link>。
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-ink">偏差结论</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">预测区间</dt>
              <dd className="font-medium">{retro.predictedBucket || "未知"} · 中枢 {retro.predictedCenter ?? "-"}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">实际区间</dt>
              <dd className="font-medium">{retro.actualBucket}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">区间命中</dt>
              <dd className="flex items-center gap-1.5 font-medium">
                {hit == null ? (
                  <span className="text-slate-500">未知</span>
                ) : hit ? (
                  <><CheckCircle2 className="h-4 w-4 text-emerald-600" /><span className="text-emerald-600">是</span></>
                ) : (
                  <><XCircle className="h-4 w-4 text-clay" /><span className="text-clay">否</span></>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">中枢偏差</dt>
              <dd className={`font-medium tabular-nums ${deviation != null && Math.abs(deviation) > 300 ? "text-clay" : ""}`}>
                {deviation == null ? "未知" : `${deviation > 0 ? "+" : ""}${deviation}%`}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">方向判断</dt>
              <dd className={`font-medium ${DIRECTION_TONE[retro.direction]}`}>{DIRECTION_LABEL[retro.direction]}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-ink">实际表现</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">点赞</dt>
              <dd className="font-semibold tabular-nums">{metrics.likes.toLocaleString("zh-CN")}</dd>
            </div>
            {metrics.saves != null && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">收藏</dt>
                <dd className="font-medium tabular-nums">{metrics.saves.toLocaleString("zh-CN")}</dd>
              </div>
            )}
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">评论</dt>
              <dd className="font-medium tabular-nums">{metrics.comments.toLocaleString("zh-CN")}</dd>
            </div>
            {metrics.shares != null && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">转发</dt>
                <dd className="font-medium tabular-nums">{metrics.shares.toLocaleString("zh-CN")}</dd>
              </div>
            )}
            {metrics.views != null && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">播放（自报）</dt>
                <dd className="font-medium tabular-nums">{metrics.views.toLocaleString("zh-CN")}</dd>
              </div>
            )}
            {metrics.followersGained != null && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">关注增长</dt>
                <dd className="font-medium tabular-nums">{metrics.followersGained.toLocaleString("zh-CN")}</dd>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
              <span>来源</span>
              <span>{metrics.source === "auto_scrape" ? "浏览器自动抓取" : "手动录入"}</span>
            </div>
            {metrics.url && (
              <div className="pt-1">
                <a
                  href={metrics.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-tide hover:underline"
                >
                  打开抖音链接
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </dl>
        </section>
      </div>

      {(retro.verified.length > 0 || retro.overturned.length > 0) && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-ink">判断核对</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {retro.verified.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-emerald-700">已验证</h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                  {retro.verified.map((item, i) => (
                    <li key={i} className="flex gap-2"><span className="text-emerald-600">✓</span>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {retro.overturned.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-clay">被推翻</h3>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                  {retro.overturned.map((item, i) => (
                    <li key={i} className="flex gap-2"><span className="text-clay">✗</span>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {retro.observations.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-ink">观察候选</h2>
          <ul className="mt-3 space-y-2">
            {retro.observations.map((obs) => (
              <li key={obs.id} className="rounded-md border border-slate-200 p-3">
                <p className="text-sm font-medium text-ink">{obs.title}</p>
                <p className="mt-1 text-xs text-slate-500">证据：{obs.evidence}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {metrics.topComments.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-ink">代表性评论</h2>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
            {metrics.topComments.map((c, i) => (
              <li key={i} className="rounded bg-paper px-3 py-2 text-xs">{c}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
