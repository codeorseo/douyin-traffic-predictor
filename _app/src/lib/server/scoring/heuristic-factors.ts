import type { FactorEvaluation } from "@/lib/domain/scoring-factors";
import { FACTOR_META } from "@/lib/domain/scoring-factors";
import { evaluateDouyinPlatformFit } from "../platform-fit/douyin-evaluate";

function clamp(value: number, min = 1, max = 10) {
  return Math.max(min, Math.min(max, Math.round(value * 10) / 10));
}

function includesAny(text: string, words: string[]) {
  return words.some((w) => text.includes(w));
}

// ---------------------------------------------------------------------------
// Title hook signals (generic hook categories)
// ---------------------------------------------------------------------------

type HookSignal = { name: string; score: number };

function matchTitleHooks(text: string): HookSignal[] {
  const matches: HookSignal[] = [];

  // 悬念 / 秘密感
  if (includesAny(text, ["千万", "别", "悄悄", "偷偷", "秘密", "不知道", "竟然"])) {
    matches.push({ name: "悬念", score: 8.0 });
  }

  // 揭秘 / 实测
  if (includesAny(text, ["曝光", "揭秘", "实测", "真实", "对比", "评测"])) {
    matches.push({ name: "揭秘", score: 7.5 });
  }

  // 利益承诺 / 结果量化
  if (includesAny(text, ["省", "搞定", "效率", "翻倍", "分钟", "秒", "下班"])) {
    matches.push({ name: "利益承诺", score: 7.5 });
  }

  // 人群点名
  if (includesAny(text, ["大学生", "打工人", "职场", "程序员", "学生", "宝妈"])) {
    matches.push({ name: "人群点名", score: 7.0 });
  }

  // 数字列举
  if (/\d+个|\d+款|\d+招/.test(text)) {
    matches.push({ name: "数字列举", score: 6.5 });
  }

  return matches;
}

// ---------------------------------------------------------------------------
// Product description quality (generic feature signals)
// ---------------------------------------------------------------------------

function checkDemoElements(text: string) {
  const lower = text.toLowerCase();
  return {
    specificFunc: includesAny(text, ["自动", "一键", "识别", "生成", "转写", "翻译", "分析", "整理", "输出"]),
    timeQuant: /\d+\s*(秒|分钟|小时|min)/.test(text),
    freeEmphasis: includesAny(lower, ["免费", "完全免费", "不要钱", "不用登录", "免登录", "开源"])
  };
}

// ---------------------------------------------------------------------------
// Narrative structure (generic opening / body / closing signals)
// ---------------------------------------------------------------------------

function checkNarrativeStructure(lines: string[]) {
  const text = lines.join("\n");
  const totalLines = lines.length;

  const opening = lines.slice(0, Math.max(1, Math.ceil(totalLines * 0.2))).join(" ");
  const hasHook = includesAny(opening, [
    "你", "教你", "告诉你", "免费", "收藏", "千万别", "一定要", "看完"
  ]);

  const body = lines.slice(Math.ceil(totalLines * 0.2), Math.ceil(totalLines * 0.8)).join(" ");
  const hasBody = body.length > 30;

  const closing = lines.slice(Math.max(0, Math.floor(totalLines * 0.8))).join(" ");
  const hasClose = includesAny(closing, ["关注", "收藏", "码住", "下次", "别走", "转发"]);

  const parts = [hasHook, hasBody, hasClose].filter(Boolean).length;
  return { parts, hasHook, hasBody, hasClose };
}

// ---------------------------------------------------------------------------
// Rhythm (generic text rhythm detection)
// ---------------------------------------------------------------------------

function checkRhythm(scriptText: string) {
  const sentences = scriptText.split(/[。！？.!?\n]+/).filter((s) => s.trim().length > 3);
  const text = scriptText;

  const hasTwist = includesAny(text, ["但是", "然而", "不过", "可是", "其实", "反过来", "没想到", "更离谱", "最牛"]);
  const hasRetain = includesAny(text, ["往下看", "接下来", "重点", "核心", "压轴", "彩蛋", "最后"]);
  const cycles = (text.match(/(?:第[一二三四五六七八九十\d]+|[123456789]\s*[\.、])/g) || []).length;

  let score = 4;
  if (hasTwist) score += 1.5;
  if (hasRetain) score += 1;
  if (cycles >= 2) score += 1;
  if (cycles >= 4) score += 1;

  return { score: clamp(score), hasTwist, hasRetain, cycles };
}

// ---------------------------------------------------------------------------
// Collection signals (generic CTA detection)
// ---------------------------------------------------------------------------

function checkCollectionSignals(text: string, lines: string[]) {
  const signals: string[] = [];

  const toolMentions = (text.match(/(?:第[一二三四五六七八九十\d]+个|第二个|第三个|第四个)/g) || []).length;
  if (toolMentions >= 1) signals.push(`提及 ${toolMentions + 1} 个对象`);

  if (includesAny(text, ["收藏", "码住", "先收藏", "收藏起来"])) {
    signals.push("收藏引导");
  }

  const sceneKeywords = ["开会", "写报告", "做PPT", "整理", "翻译", "记笔记", "画图", "算账", "写文案"];
  const sceneCount = sceneKeywords.filter((kw) => text.includes(kw)).length;
  if (sceneCount >= 3) signals.push(`场景密度(${sceneCount}个)`);
  else if (sceneCount >= 1) signals.push(`有场景覆盖(${sceneCount}个)`);

  return signals;
}

// ---------------------------------------------------------------------------
// Main evaluation function
// ---------------------------------------------------------------------------

/**
 * Evaluate all 7 heuristic factors from the script text.
 */
export function evaluateHeuristicFactors(
  scriptText: string,
  extra?: { title?: string }
): FactorEvaluation[] {
  const fit = evaluateDouyinPlatformFit(scriptText);
  const text = scriptText.toLowerCase();
  const rawLen = scriptText.replace(/\s/g, "").length;
  const lines = scriptText.split(/\r?\n/).filter((l) => l.trim());
  const firstLine = lines[0]?.trim() ?? "";
  const firstThirtyChars = scriptText.slice(0, 30);

  const titleForEval = extra?.title?.trim() || firstLine;

  // ---- Shared signals -------------------------------------------------------
  const titleHooks = matchTitleHooks(titleForEval || scriptText);
  const demoElements = checkDemoElements(scriptText);
  const structure = checkNarrativeStructure(lines);
  const rhythm = checkRhythm(scriptText);
  const collectionSignals = checkCollectionSignals(scriptText, lines);

  // Emotion density via punctuation & emphasis (no vocabulary dependency)
  const exclCount = (firstThirtyChars.match(/[！!]/g) || []).length;
  const emotionInFirst30 = exclCount >= 1 || /(太|超|绝|真的)/.test(firstThirtyChars);
  const emphCount = (text.match(/[！!]/g) || []).length;

  // ---- hook_strength ---------------------------------------------------------
  const baseHook = fit.features.hook_3s;
  const hasExcl = /[！!]/.test(firstThirtyChars);
  const hasDigit = /\d/.test(firstThirtyChars);
  const hasQuestion = /[?？]/.test(firstThirtyChars);
  const hasHookSignal = titleHooks.length > 0;
  const hookBoost =
    (hasExcl ? 0.5 : 0) + (hasDigit ? 0.5 : 0) + (hasQuestion ? 0.3 : 0) +
    (hasHookSignal ? 0.8 : 0) + (emotionInFirst30 ? 0.5 : 0);
  const hookScore = clamp(baseHook + hookBoost);

  // ---- title_hook_power ------------------------------------------------------
  const bestHookScore = titleHooks.length > 0
    ? Math.max(...titleHooks.map((h) => h.score))
    : (firstLine.length > 6 ? 3 : 2);
  const hookCount = titleHooks.length;

  // ---- narrative_structure ---------------------------------------------------
  const hasIntro = /[：:]/.test(lines[0] ?? "") || firstLine.length > 8;
  const hasTurn = includesAny(text, ["但是", "然而", "不过", "可是", "其实", "反过来", "没想到"]);
  const hasSummary = includesAny(text, ["所以", "总结", "记住", "最后", "核心就是", "一句话"]);
  const hasList = /(\d+[\.、]|第一|第二|第三|第[一二三四五六七八九十])/.test(scriptText);
  const structParts = [hasIntro, hasTurn, hasSummary, hasList].filter(Boolean).length;

  const structScore = clamp(Math.max(2 + structParts * 2, 2 + structure.parts * 2));

  // ---- completion_risk ---------------------------------------------------------
  const baseRisk = fit.features.completion_risk;
  const paraLengths = lines.map((l) => l.length);
  const avgLen = paraLengths.length > 0 ? paraLengths.reduce((s, l) => s + l, 0) / paraLengths.length : 0;
  const variance =
    paraLengths.length > 1
      ? paraLengths.reduce((s, l) => s + (l - avgLen) ** 2, 0) / paraLengths.length
      : 0;
  const hasGoodRhythm = variance > 40;
  const hasStickyWord = includesAny(text, ["彩蛋", "最后", "压轴", "重点来了", "往下看", "别走"]);

  const rhythmBonus = (rhythm.score >= 7 ? -0.8 : rhythm.score >= 5 ? -0.4 : 0);
  const riskAdj = (hasGoodRhythm ? -0.8 : 0) + (hasStickyWord ? -1 : 0) + rhythmBonus;
  const riskScore = clamp(baseRisk + riskAdj);

  // ---- interaction_potential ----------------------------------------------------
  const commentTrigger = fit.features.comment_trigger;
  const shareIdentity = fit.features.share_identity;
  const breakoutPotential = fit.features.breakout_potential;
  const hasControversy = includesAny(text, ["争议", "反对", "不同意", "我不这么认为", "被骂", "质疑", "翻车"]);
  const hasQuote = /["「」『』""''].{6,}/.test(scriptText);
  const hasAtFriend = includesAny(text, ["@朋友", "转给你", "分享给", "让ta", "让你朋友"]);
  const interactionBase = (commentTrigger + shareIdentity + breakoutPotential) / 3;

  const collBonus = collectionSignals.length >= 3 ? 1.0 : collectionSignals.length >= 2 ? 0.6 : collectionSignals.length >= 1 ? 0.3 : 0;
  const interactionBoost = (hasControversy ? 0.8 : 0) + (hasQuote ? 0.6 : 0) + (hasAtFriend ? 0.6 : 0) + collBonus;
  const interactionScore = clamp(interactionBase + interactionBoost);

  // ---- product_demo_quality ------------------------------------------------------
  const demoParts = [demoElements.specificFunc, demoElements.timeQuant, demoElements.freeEmphasis].filter(Boolean).length;
  const demoScore = clamp(2.5 + demoParts * 1.5);

  // ---- emotional_trigger_density ---------------------------------------------------
  const earlyEmph = (lines.slice(0, 3).join(" ").match(/[！!]/g) || []).length;
  const emotionDensityScore = clamp(
    3 + emphCount * 0.8 + earlyEmph * 0.5
  );

  return [
    {
      key: "hook_strength",
      source: "heuristic",
      score: hookScore,
      confidence: rawLen < 80 ? 0.5 : 0.85,
      weight: FACTOR_META.hook_strength.defaultWeight,
      enabled: true,
      rationale: `前3秒检测：${[hasQuestion && "反问", hasExcl && "感叹", hasDigit && "数字", hasHookSignal && "标题钩子", emotionInFirst30 && "情绪强调"].filter(Boolean).join("、") || "无明显钩子信号"}`,
      evidence: [firstThirtyChars.slice(0, 20)],
      degraded: false,
    },
    {
      key: "title_formula_power",
      source: "heuristic",
      score: bestHookScore,
      confidence: extra?.title ? 0.9 : rawLen < 30 ? 0.4 : 0.7,
      weight: FACTOR_META.title_formula_power.defaultWeight,
      enabled: true,
      rationale: hookCount > 0
        ? `标题钩子 ${hookCount} 类：${titleHooks.map((h) => h.name).join("、")}${extra?.title ? "（基于独立标题）" : ""}`
        : `未检测到强钩子${extra?.title ? "（已评估独立标题）" : "，基础标题"}`,
      evidence: [(titleForEval || firstLine).slice(0, 40)],
      degraded: false,
    },
    {
      key: "narrative_structure",
      source: "heuristic",
      score: structScore,
      confidence: rawLen < 120 ? 0.5 : 0.8,
      weight: FACTOR_META.narrative_structure.defaultWeight,
      enabled: true,
      rationale: `叙事结构 ${structParts}/4：${[hasIntro && "引入", hasTurn && "转折", hasSummary && "总结", hasList && "列表"].filter(Boolean).join("、") || "无明显结构"}`,
      evidence: [],
      degraded: false,
    },
    {
      key: "completion_risk",
      source: "heuristic",
      score: riskScore,
      confidence: rawLen < 80 ? 0.4 : 0.75,
      weight: FACTOR_META.completion_risk.defaultWeight,
      enabled: true,
      rationale: riskScore >= 7
        ? `完播风险偏高：${rhythm.score < 5 ? "节奏偏平" : "脚本较长"}（节奏检测 ${rhythm.score}/10）`
        : `完播风险可控${rhythm.hasTwist ? "（有转折保持注意力）" : ""}`,
      evidence: [`${rawLen}字 / ${lines.length}行 / 节奏 ${rhythm.score}/10`],
      degraded: false,
    },
    {
      key: "interaction_potential",
      source: "heuristic",
      score: interactionScore,
      confidence: rawLen < 80 ? 0.45 : 0.8,
      weight: FACTOR_META.interaction_potential.defaultWeight,
      enabled: true,
      rationale: collectionSignals.length > 0
        ? `互动信号：${collectionSignals.join("、")}`
        : `基础互动潜力：${[hasControversy && "争议", hasQuote && "金句", hasAtFriend && "@朋友"].filter(Boolean).join("、") || "暂无强信号"}`,
      evidence: collectionSignals.slice(0, 2),
      degraded: false,
    },
    {
      key: "product_demo_quality",
      source: "heuristic",
      score: demoScore,
      confidence: rawLen < 60 ? 0.4 : 0.65,
      weight: FACTOR_META.product_demo_quality.defaultWeight,
      enabled: true,
      rationale: `产品描述要素 ${demoParts}/3：${[demoElements.specificFunc && "功能", demoElements.timeQuant && "时间量化", demoElements.freeEmphasis && "免费"].filter(Boolean).join("、") || "无明显产品描述"}`,
      evidence: [],
      degraded: false,
    },
    {
      key: "emotional_trigger_density",
      source: "heuristic",
      score: emotionDensityScore,
      confidence: rawLen < 40 ? 0.35 : 0.6,
      weight: FACTOR_META.emotional_trigger_density.defaultWeight,
      enabled: true,
      rationale: emphCount > 0
        ? `强调语气 ${emphCount} 处（前3行 ${earlyEmph} 处）`
        : "未检测到明显的情绪强调",
      evidence: [],
      degraded: false,
    },
  ];
}
