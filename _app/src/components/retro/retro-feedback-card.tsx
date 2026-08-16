import { TrendingUp, TrendingDown, Minus, CheckCircle2, XCircle, Lightbulb, Search } from "lucide-react";
import type { RetroFeedback } from "@/lib/server/retro-feedback";

export function RetroFeedbackCard({ feedback }: { feedback: RetroFeedback }) {
  const likes = feedback.currentActualLikes?.toLocaleString("zh-CN") ?? "-";
  const bucket = feedback.currentPredictedBucket ?? "未知";

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
      <h3 className="text-sm font-semibold text-ink">学习总结</h3>

      {/* Current result */}
      <div className={`flex items-start gap-3 rounded-md p-3 ${
        feedback.currentHit ? "bg-emerald-50 border border-emerald-200" : "bg-amber-50 border border-amber-200"
      }`}>
        {feedback.currentHit ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        ) : (
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        )}
        <div className="text-sm">
          <p className={feedback.currentHit ? "text-emerald-800" : "text-amber-800"}>
            预测 <span className="font-semibold">{bucket}</span>，实际{" "}
            <span className="font-semibold">{likes}</span> 点赞，
            {feedback.currentHit ? "命中！" : "未命中"}
          </p>
          {feedback.currentDeviationPct != null && (
            <p className={`mt-0.5 text-xs ${
              Math.abs(feedback.currentDeviationPct) > 300 ? "text-clay" : "text-slate-600"
            }`}>
              中枢偏差：{feedback.currentDeviationPct > 0 ? "+" : ""}{feedback.currentDeviationPct}%
            </p>
          )}
        </div>
      </div>

      {/* Trend */}
      {feedback.sampleSize >= 2 && (
        <div className="flex items-start gap-3 rounded-md bg-slate-50 border border-slate-200 p-3">
          {feedback.trendDirection === "up" ? (
            <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : feedback.trendDirection === "down" ? (
            <TrendingDown className="mt-0.5 h-5 w-5 shrink-0 text-clay" />
          ) : (
            <Minus className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
          )}
          <div className="text-sm text-slate-700">
            <p>
              最近 {Math.min(feedback.sampleSize, 3)} 条命中率{" "}
              <span className="font-semibold text-ink">{feedback.recentHitRate}%</span>
              {feedback.previousHitRate > 0 && (
                <span className="text-slate-500">
                  ，前一批 {feedback.previousHitRate}%，
                  {feedback.trendDirection === "up" && (
                    <span className="text-emerald-600 font-medium">判断变准了</span>
                  )}
                  {feedback.trendDirection === "down" && (
                    <span className="text-clay font-medium">稍有波动</span>
                  )}
                  {feedback.trendDirection === "stable" && (
                    <span>保持稳定</span>
                  )}
                </span>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Best category */}
      {feedback.bestCategory && (
        <div className="flex items-start gap-3">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p className="text-sm text-slate-700">
            对<span className="font-medium text-ink">「{feedback.bestCategory}」</span>类内容的预测尤其准
          </p>
        </div>
      )}

      {/* Weak direction hint */}
      {feedback.weakDirection && (
        <div className="flex items-start gap-3">
          <Search className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p className="text-sm text-slate-600">
            最近容易{feedback.weakDirection === "overestimated" ? "高估" : "低估"}点赞量，
            下次预测时可以适当{feedback.weakDirection === "overestimated" ? "保守一些" : "大胆一些"}
          </p>
        </div>
      )}

      {/* Sample size note */}
      {feedback.sampleSize < 3 && (
        <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
          已有 {feedback.sampleSize} 条复盘数据，再复盘 {3 - feedback.sampleSize} 条可解锁趋势分析
        </p>
      )}
    </div>
  );
}
