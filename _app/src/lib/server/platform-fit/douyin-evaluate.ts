import type { Confidence, DouyinPlatformFit } from "@/lib/domain/types";

function clampScore(value: number) {
  return Math.max(1, Math.min(10, Math.round(value)));
}

function includesAny(text: string, words: string[]) {
  return words.some((word) => text.includes(word));
}

export function evaluateDouyinPlatformFit(scriptText: string): DouyinPlatformFit {
  const text = scriptText.toLowerCase();
  const length = scriptText.replace(/\s/g, "").length;
  const lines = scriptText.split(/\r?\n/).filter((line) => line.trim());

  const hasQuestion = /[?？]/.test(scriptText);
  const hasList = /(\d+[\.、]|第一|第二|第三|第[一二三四五六七八九十])/.test(scriptText);
  const hasCallout = includesAny(scriptText, [
    "你",
    "大家",
    "朋友",
    "打工人",
    "老板",
    "收藏",
    "转发"
  ]);
  const hasConflict = includesAny(scriptText, [
    "但是",
    "避坑",
    "别再",
    "真相",
    "问题",
    "误区",
    "不建议"
  ]);
  const hasUseful = includesAny(scriptText, [
    "步骤",
    "方法",
    "清单",
    "模板",
    "工具",
    "技巧",
    "教程",
    "复盘"
  ]);

  const hook = clampScore(4 + (hasQuestion ? 2 : 0) + (hasConflict ? 2 : 0) + (hasCallout ? 1 : 0));
  const completionRisk = clampScore(
    3 + (length > 800 ? 3 : 0) + (length > 1400 ? 2 : 0) + (lines.length > 24 ? 1 : 0) - (hasList ? 1 : 0)
  );
  const commentTrigger = clampScore(3 + (hasQuestion ? 2 : 0) + (hasConflict ? 2 : 0) + (hasCallout ? 1 : 0));
  const shareIdentity = clampScore(3 + (hasUseful ? 2 : 0) + (hasCallout ? 2 : 0) + (hasList ? 1 : 0));
  const replayValue = clampScore(3 + (hasUseful ? 3 : 0) + (hasList ? 2 : 0) + (length > 250 ? 1 : 0));
  const breakoutPotential = clampScore(4 + (hook >= 7 ? 1 : 0) + (hasUseful ? 1 : 0) - (length > 1200 ? 2 : 0));

  const confidence: Confidence = length < 80 ? "low" : length < 240 ? "medium" : "medium";

  return {
    platform: "douyin",
    confidence,
    affectsBucket: false,
    features: {
      hook_3s: hook,
      completion_risk: completionRisk,
      comment_trigger: commentTrigger,
      share_identity: shareIdentity,
      replay_value: replayValue,
      breakout_potential: breakoutPotential
    },
    summary:
      "P0 降级模式基于脚本长度、问题感、清单感、实用价值和冲突表达给出代理特征评分。",
    risks: [
      completionRisk >= 7
        ? "脚本偏长或段落较多，完播风险偏高。"
        : "完播风险可控，但仍需要拍摄节奏配合。",
      breakoutPotential <= 5
        ? "破圈理解成本偏高，建议强化开头的通用问题。"
        : "具备一定陌生人理解和扩散基础。"
    ],
    suggestions: [
      "把最强结论前置到前三秒。",
      hasList ? "保留清单结构，拍摄时用字幕强化层次。" : "可以加入 3 点式结构，降低观看负担。",
      "复盘时重点观察评论是否围绕开头钩子展开。"
    ]
  };
}
