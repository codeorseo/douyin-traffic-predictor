import type { FactorEvaluation } from "@/lib/domain/scoring-factors";
import { FACTOR_META } from "@/lib/domain/scoring-factors";

function clamp(value: number, min = 1, max = 10) {
  return Math.max(min, Math.min(max, Math.round(value * 10) / 10));
}

function includesAny(text: string, words: string[]) {
  return words.some((w) => text.includes(w));
}

// ---------------------------------------------------------------------------
// Platform banned words (from 抖音脚本审核 Skill + 平台规则)
// ---------------------------------------------------------------------------

const BANNED_WORDS = [
  "软件", "APP", "应用", "app",
  "绝对", "第一", "唯一", "最好", "顶级", "无敌",
  "下载", "安装", "app store", "google play"
];

const BANNED_REPLACEMENTS: Record<string, string> = {
  "软件": "工具", "APP": "工具", "app": "工具",
  "应用": "工具"
};

// ---------------------------------------------------------------------------
// Product combination (generic tool-mention detection)
// ---------------------------------------------------------------------------

function checkToolCombo(text: string) {
  // Tool count: how many distinct tools/products are referenced
  const toolReferences = (text.match(/(?:第[一二三四五六七八九十\d]+个|第二个|第三个|第四个|还有|另外)/g) || []).length;
  const hasMainProduct = (text.match(/(?:第一个|[1一]\.)/) || []).length > 0;
  const hasCompanionTools = toolReferences >= 2;

  return {
    toolCount: toolReferences + (hasMainProduct ? 1 : 0),
    hasMainProduct,
    hasCompanionTools,
    signals: [
      hasMainProduct && "有主推产品",
      hasCompanionTools && `提及 ${toolReferences}+1 个对象`,
    ].filter(Boolean) as string[]
  };
}

// ---------------------------------------------------------------------------
// Hashtag strategy (identity / attribute / topical / emotional layers)
// ---------------------------------------------------------------------------

function checkHashtagStrategy(text: string) {
  const lower = text.toLowerCase();

  const layer1Signals = [
    includesAny(text, ["职场", "打工人", "文员", "大学生", "程序员", "会计", "运营", "设计", "教师"]),
    includesAny(text, ["学生", "上班", "工作", "实习", "求职"])
  ];

  const layer2Signals = [
    includesAny(text, ["办公技巧", "干货", "效率", "教程", "方法", "技能", "学习"]),
    /(技巧|干货|方法|教程|指南)/.test(text)
  ];

  const layer3Signals = [
    includesAny(text, ["AI", "人工智能", "效率工具", "自动化", "免费工具", "摸鱼"]),
    /(工具|神器|网站|AI)/i.test(text)
  ];

  const layer4Signals = [
    includesAny(text, ["躺平", "早下班", "摸鱼", "上班必备", "偷偷", "悄悄"]),
    /(不用加班|省心|轻松|舒服)/.test(text)
  ];

  const layer1 = layer1Signals.some(Boolean) ? 1 : 0;
  const layer2 = layer2Signals.some(Boolean) ? 0.8 : 0;
  const layer3 = layer3Signals.some(Boolean) ? 0.7 : 0;
  const layer4 = layer4Signals.some(Boolean) ? 0.6 : 0;

  const completeness = layer1 + layer2 + layer3 + layer4;

  // Check if first (broadest) tag is present
  const hasBroadFirst = layer1 > 0;

  return { completeness, hasBroadFirst, layer1, layer2, layer3, layer4 };
}

// ---------------------------------------------------------------------------
// Platform compliance check (from 脚本审核 Skill)
// ---------------------------------------------------------------------------

function checkCompliance(text: string) {
  const banned = BANNED_WORDS.filter((w) => text.includes(w));
  const hasBanned = banned.length > 0;

  // Absolute claim detection
  const hasAbsoluteClaim = includesAny(text, ["绝对", "第一", "唯一", "最好", "顶级", "无敌", "永远"]);

  // Count violations
  const violationCount = banned.length + (hasAbsoluteClaim ? 1 : 0);

  // Suggested replacements
  const suggestions: string[] = [];
  for (const word of banned) {
    if (BANNED_REPLACEMENTS[word]) {
      suggestions.push(`"${word}" → "${BANNED_REPLACEMENTS[word]}"`);
    }
  }
  if (hasAbsoluteClaim) suggestions.push("删除绝对化用语");

  return {
    hasBanned,
    hasAbsoluteClaim,
    violationCount,
    bannedWords: banned,
    suggestions
  };
}

/**
 * Layer 4 – Platform algorithm knowledge factors.
 * v2: Added content_tool_combo, hashtag_strategy_score, platform_compliance.
 * Enhanced long_tail_value with collection rate prediction.
 *
 * @param extra.hashtags — 用户真实输入的话题词（优先用于话题策略评分）
 */
export function evaluateKnowledgeFactors(
  scriptText: string,
  extra?: { hashtags?: string[] }
): FactorEvaluation[] {
  const text = scriptText.toLowerCase();
  const rawLen = scriptText.replace(/\s/g, "").length;

  const toolCombo = checkToolCombo(scriptText);
  // Use real hashtags if provided, otherwise check script text
  const hashtagText = extra?.hashtags?.length
    ? extra.hashtags.join(" ")
    : scriptText;
  const hashtag = checkHashtagStrategy(hashtagText);
  const hasRealHashtags = (extra?.hashtags?.length ?? 0) > 0;
  const compliance = checkCompliance(scriptText);

  // ---- traffic_pool_fitness (updated for 2026) -------------------------------
  const hasHook = includesAny(scriptText.slice(0, 60), ["你", "?", "？", "！", "!", "不", "别"]);
  const shortEnough = rawLen < 800;
  const tier1 = (hasHook ? 1 : 0) + (shortEnough ? 1 : 0);

  const hasLikeTrigger = includesAny(text, ["觉得有用", "收藏", "点赞", "双击"]);
  const tier2 = tier1 + (hasLikeTrigger ? 1 : 0);

  const hasComment = /[?？]/.test(scriptText) || includesAny(text, ["你觉得", "评论区", "留言", "说说"]);
  const hasShare = includesAny(text, ["转发", "分享", "@", "朋友", "同事"]);
  const tier3 = tier2 + (hasComment ? 1 : 0) + (hasShare ? 1 : 0);

  const hasFollowHook = includesAny(text, ["关注", "系列", "下期", "后续", "连载"]);
  const hasDeepContent = rawLen > 300;
  const hasCollectionSignal = includesAny(text, ["收藏", "码住", "悄悄", "保存"]);
  const tier4 = tier3 + (hasFollowHook ? 1 : 0) + (hasDeepContent ? 1 : 0) + (hasCollectionSignal ? 0.5 : 0);

  const poolScore = clamp(3 + tier4);

  // ---- content_tool_combo (new) ----------------------------------------------
  const comboScore = clamp(
    3 +
    (toolCombo.hasMainProduct ? 1.5 : 0) +
    (toolCombo.hasCompanionTools ? 1.5 : 0) +
    (toolCombo.toolCount >= 3 ? 0.5 : 0)
  );

  // ---- hashtag_strategy_score (new) ------------------------------------------
  const hashtagScore = clamp(3 + hashtag.completeness * 2.5);

  // ---- long_tail_value (enhanced with collection prediction) ------------------
  const hasSteps = /步骤|第\d步|step\s*\d/i.test(scriptText);
  const hasToolList = includesAny(text, ["工具", "app", "网站", "插件", "模板", "清单", "列表"]);
  const hasReference = includesAny(text, ["保存", "收藏", "反复看", "回看", "截图", "记下来"]);
  const hasEvergreen = includesAny(text, ["通用", "长期", "底层", "原理", "方法论", "框架", "体系"]);
  const hasNumbered = /(\d+个|\d+条|\d+种|\d+步)/.test(scriptText);
  const hasComparison = includesAny(text, ["对比", "vs", "区别", "优劣势", "哪个好"]);

  const hasToolCombination = toolCombo.toolCount >= 3;

  const longTailSignals = [
    hasSteps, hasToolList, hasReference, hasEvergreen, hasNumbered, hasComparison,
    hasToolCombination
  ].filter(Boolean).length;

  // Higher ceiling for long-tail: up to 10 factors now
  const longTailScore = clamp(2.5 + longTailSignals * 0.9);

  // ---- platform_compliance (new, reverse factor!) ----------------------------
  // Higher score = higher risk = WORSE. Fusion handles it as normal, but
  // we mark it as reverse so the UI can explain.
  const complianceScore = clamp(
    1 + compliance.violationCount * 3 + (compliance.hasAbsoluteClaim ? 1 : 0)
  );
  // Invert for fusion: 1 (low risk) → score 10 (good), 10 (high risk) → score 1 (bad)
  const complianceScoreInverted = 11 - complianceScore;

  return [
    {
      key: "traffic_pool_fitness",
      source: "knowledge",
      score: poolScore,
      confidence: 0.7,
      weight: FACTOR_META.traffic_pool_fitness.defaultWeight,
      enabled: true,
      rationale: `流量池适配度：满足 ${tier4.toFixed(1)}/7 个层级指标${hasCollectionSignal ? "（含收藏引导）" : ""}`,
      evidence: [
        hasHook ? "Tier1 ✓ 有钩子" : "Tier1 ✗ 缺少钩子",
        hasLikeTrigger ? "Tier2 ✓ 点赞引导" : "",
        hasComment ? "Tier3 ✓ 评论触发" : "",
        hasShare ? "Tier3 ✓ 分享触发" : "",
        hasFollowHook ? "Tier4 ✓ 关注引导" : "",
        hasCollectionSignal ? "收藏引导 ✓" : ""
      ].filter(Boolean),
      degraded: false,
    },
    {
      key: "content_tool_combo",
      source: "knowledge",
      score: comboScore,
      confidence: toolCombo.hasMainProduct ? 0.7 : 0.4,
      weight: FACTOR_META.content_tool_combo.defaultWeight,
      enabled: true,
      rationale: toolCombo.signals.length > 0
        ? `产品组合：${toolCombo.signals.join("、")}`
        : "未检测到产品组合模式（单产品或无明确主推）",
      evidence: [
        toolCombo.hasMainProduct ? "有主推产品 ✓" : "",
        toolCombo.hasCompanionTools ? "有搭配对象 ✓" : ""
      ].filter(Boolean),
      degraded: false,
    },
    {
      key: "hashtag_strategy_score",
      source: "knowledge",
      score: hashtagScore,
      confidence: hasRealHashtags ? 0.9 : 0.55,
      weight: FACTOR_META.hashtag_strategy_score.defaultWeight,
      enabled: true,
      rationale: `话题策略 ${hashtag.completeness.toFixed(1)}/3.1 分${hasRealHashtags ? "（基于真实话题词）" : "（从脚本推断）"}：${[
        hashtag.layer1 > 0 && "身份标签 ✓",
        hashtag.layer2 > 0 && "内容属性 ✓",
        hashtag.layer3 > 0 && "热点/功能 ✓",
        hashtag.layer4 > 0 && "情感共鸣 ✓"
      ].filter(Boolean).join("、") || "话题策略待完善"}`,
      evidence: [
        hashtag.hasBroadFirst ? "首话题宽泛 ✓" : "首话题应更宽泛",
        hashtag.completeness < 2 ? "建议补充 4 层话题词" : ""
      ].filter(Boolean),
      degraded: false,
    },
    {
      key: "long_tail_value",
      source: "knowledge",
      score: longTailScore,
      confidence: 0.75,
      weight: FACTOR_META.long_tail_value.defaultWeight,
      enabled: true,
      rationale: `长效价值信号 ${longTailSignals}/7：${[
        hasSteps && "步骤", hasToolList && "工具清单", hasReference && "收藏提示",
        hasEvergreen && "常青内容", hasNumbered && "数字化列表", hasComparison && "对比分析",
        hasToolCombination && "工具组合"
      ].filter(Boolean).join("、") || "无明显长效信号"}`,
      evidence: [],
      degraded: false,
    },
    {
      key: "platform_compliance",
      source: "knowledge",
      score: complianceScoreInverted,
      confidence: 0.8,
      weight: FACTOR_META.platform_compliance.defaultWeight,
      enabled: true,
      rationale: compliance.hasBanned || compliance.hasAbsoluteClaim
        ? `检测到 ${compliance.violationCount} 处风险：${compliance.bannedWords.join("、")}${compliance.hasAbsoluteClaim ? " + 绝对化用语" : ""}`
        : "未检测到平台合规风险",
      evidence: compliance.suggestions.slice(0, 3),
      degraded: false,
    },
  ];
}
