import type { PredictionDraft } from "@/lib/domain/types";
import { FACTOR_META } from "@/lib/domain/scoring-factors";
import { douyinFeatureLabels } from "@/lib/domain/douyin-platform-fit";
import type { DouyinPlatformFit, DouyinFeatureKey } from "@/lib/domain/types";

type Props = {
  draft: PredictionDraft;
};

export function PredictionSummary({ draft }: Props) {
  const lines = buildSummary(draft);

  if (!lines) return null;

  return (
    <div className="rounded-lg border border-moss/20 bg-moss/5 p-4">
      <div className="text-sm font-semibold text-moss">💬 预判概览</div>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-slate-700">
        {lines.map((line, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-moss/40" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function buildSummary(draft: PredictionDraft): string[] | null {
  const lines: string[] = [];
  const fs = draft.factorScores;
  if (!fs) return null;

  // Line 1: Predicted range + center
  lines.push(
    `预测区间：**${draft.predictedBucket}**（中枢 ${draft.predictedCenter.toLocaleString("zh-CN")} 点赞）`
  );

  // Line 2: Top strengths (score >= 7, not degraded)
  const topFactors = fs.factors
    .filter((f) => f.score >= 7 && !f.degraded)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (topFactors.length > 0) {
    const labels = topFactors.map((f) => FACTOR_META[f.key]?.label || f.key);
    lines.push(`优势：**${labels.join("、")}** 评分较高，这是这条脚本能跑上去的主要原因。`);
  }

  // Line 3: Weaknesses / risks (score <= 4, not degraded, or douyin fit risks)
  const weakFactors = fs.factors
    .filter((f) => f.score <= 4 && !f.degraded)
    .sort((a, b) => a.score - b.score)
    .slice(0, 2);

  const fitRisks = (draft.platformFit ? buildFitRisks(draft.platformFit) : []).slice(0, 2);

  const riskParts: string[] = [];
  if (weakFactors.length > 0) {
    riskParts.push(...weakFactors.map((f) => FACTOR_META[f.key]?.label || f.key));
  }
  if (fitRisks.length > 0) {
    riskParts.push(...fitRisks);
  }

  if (riskParts.length > 0) {
    lines.push(`风险：**${riskParts.join("、")}** 偏弱，可能拉低上限。`);
  }

  // Line 4: Actionable suggestion
  const suggestions = buildSuggestions(weakFactors, fitRisks);
  if (suggestions.length > 0) {
    lines.push(suggestions[0]);
  }

  return lines;
}

function buildFitRisks(fit: DouyinPlatformFit): string[] {
  const risks: string[] = [];
  for (const key of Object.keys(fit.features) as DouyinFeatureKey[]) {
    const score = fit.features[key];
    if (score != null && score <= 4) {
      risks.push(douyinFeatureLabels[key]?.label || key);
    }
  }
  return risks;
}

function buildSuggestions(
  weakFactors: Array<{ key: string; source: string }>,
  fitRisks: string[]
): string[] {
  const suggestions: string[] = [];

  for (const f of weakFactors) {
    switch (f.key) {
      case "hook_strength":
        suggestions.push('💡 建议加强开头：用「禁止泄露」「曝光揭秘」类标题句式，或加一句反问/感叹开头。');
        break;
      case "interaction_potential":
        suggestions.push('💡 互动偏弱，试试加「评论区告诉我你的想法」或「转发给那个需要的朋友」。');
        break;
      case "emotional_trigger_density":
        suggestions.push('💡 情绪触发不足，可以加入 1-2 个强情绪词（离谱/绝了/神器等）。');
        break;
      case "product_demo_quality":
        suggestions.push('💡 产品演示不够清晰，建议加入痛点触发 + 具体功能 + 使用效果的三段式。');
        break;
      case "narrative_structure":
        suggestions.push('💡 叙事结构偏弱，试试用「钩子→主推→搭配→收尾」的四段式框架。');
        break;
    }
  }

  for (const risk of fitRisks) {
    if (risk === "前 3 秒 hook" && !suggestions.some((s) => s.includes("开头"))) {
      suggestions.push('💡 前 3 秒 hook 不够强，试试用一句反常识/痛点开场。');
    }
    if (risk === "评论触发" && !suggestions.some((s) => s.includes("评论"))) {
      suggestions.push('💡 评论触发不足，设计一个开放式提问或投票引导。');
    }
    if (risk === "转发理由" && !suggestions.some((s) => s.includes("转发"))) {
      suggestions.push('💡 转发理由不明确，试试加一句「转给你做 XX 的朋友」。');
    }
    if (risk === "复看收藏" && !suggestions.some((s) => s.includes("收藏"))) {
      suggestions.push('💡 收藏价值不够，可以加入清单步骤/工具推荐/干货整理。');
    }
  }

  return suggestions.slice(0, 2);
}
