/**
 * 多因素评分因子体系
 *
 * 16 个评分因子分 4 层来源：
 *   - heuristic (启发式): hook_strength, title_formula_power, narrative_structure,
 *     completion_risk, interaction_potential, product_demo_quality, emotional_trigger_density
 *   - llm (大模型分析): emotional_arc, topic_relevance, audience_match, content_originality
 *   - historical (历史基准): category_baseline, account_momentum
 *   - knowledge (平台知识): traffic_pool_fitness, content_tool_combo, hashtag_strategy_score,
 *     long_tail_value, platform_compliance
 *
 * 基础来源：抖音平台规则、同类型内容分析、脚本审核、KOL 筛选、5A 模型
 * v2 (2026-06-12): 从 12 因子扩展到 16 因子
 */

// ---------------------------------------------------------------------------
// Factor key & source
// ---------------------------------------------------------------------------

export type ScoringFactorKey =
  // Layer 1 – Heuristic
  | "hook_strength"
  | "title_formula_power"
  | "narrative_structure"
  | "completion_risk"
  | "interaction_potential"
  | "product_demo_quality"
  | "emotional_trigger_density"
  // Layer 2 – LLM
  | "emotional_arc"
  | "topic_relevance"
  | "audience_match"
  | "content_originality"
  // Layer 3 – Historical
  | "category_baseline"
  | "account_momentum"
  // Layer 4 – Knowledge
  | "traffic_pool_fitness"
  | "content_tool_combo"
  | "hashtag_strategy_score"
  | "long_tail_value"
  | "platform_compliance";

export type FactorSource = "heuristic" | "llm" | "historical" | "knowledge";

// ---------------------------------------------------------------------------
// Single factor evaluation result
// ---------------------------------------------------------------------------

export type FactorEvaluation = {
  key: ScoringFactorKey;
  source: FactorSource;
  /** Score 1-10 */
  score: number;
  /** Confidence 0-1 for this factor's evaluation quality */
  confidence: number;
  /** Actual weight used in fusion (normalised) */
  weight: number;
  /** Whether the factor is enabled */
  enabled: boolean;
  /** One-line rationale */
  rationale: string;
  /** Supporting evidence – quotes from the script or data */
  evidence: string[];
  /** Whether this factor is running in degraded mode (e.g. LLM unavailable) */
  degraded: boolean;
};

// ---------------------------------------------------------------------------
// User-configurable factor config
// ---------------------------------------------------------------------------

export type FactorConfig = {
  key: ScoringFactorKey;
  enabled: boolean;
  /** Manual weight override (omit to use default) */
  weightOverride?: number;
};

// ---------------------------------------------------------------------------
// Multi-factor fusion result
// ---------------------------------------------------------------------------

export type MultiFactorScore = {
  factors: FactorEvaluation[];
  /** Weighted composite score 1-10 */
  composite: number;
  /** Heuristic layer sub-score */
  heuristicSubScore: number;
  /** LLM layer sub-score (undefined when fully degraded) */
  llmSubScore?: number;
  /** Historical layer sub-score */
  historicalSubScore?: number;
  /** Knowledge layer sub-score */
  knowledgeSubScore: number;
  /** Number of non-degraded, enabled factors */
  activeFactorCount: number;
  /** List of degraded factor keys */
  degradedFactors: ScoringFactorKey[];
  /** Actual fusion weights used (after normalisation & decay) */
  fusionWeights: Record<string, number>;
};

// ---------------------------------------------------------------------------
// Factor metadata constants
// ---------------------------------------------------------------------------

export type FactorMeta = {
  key: ScoringFactorKey;
  source: FactorSource;
  label: string;
  description: string;
  /** Default weight before normalisation */
  defaultWeight: number;
};

export const FACTOR_META: Record<ScoringFactorKey, FactorMeta> = {
  // Layer 1 – Heuristic (total weight 0.38)
  hook_strength: {
    key: "hook_strength",
    source: "heuristic",
    label: "钩子力度",
    description: "前 3 秒阻挡滑走：反问/感叹/数字/悬念/人群点名 + 情绪强调",
    defaultWeight: 0.09,
  },
  title_formula_power: {
    key: "title_formula_power",
    source: "heuristic",
    label: "标题钩子力",
    description: "标题钩子分类检测：悬念/揭秘/利益承诺/人群点名/数字列举",
    defaultWeight: 0.07,
  },
  narrative_structure: {
    key: "narrative_structure",
    source: "heuristic",
    label: "叙事结构",
    description: "引入 → 转折 → 总结 → 列表的叙事元素完整度",
    defaultWeight: 0.06,
  },
  completion_risk: {
    key: "completion_risk",
    source: "heuristic",
    label: "完播风险",
    description: "中段掉人风险 + 文本节奏检测（转折/递进/循环结构）",
    defaultWeight: 0.06,
  },
  interaction_potential: {
    key: "interaction_potential",
    source: "heuristic",
    label: "互动潜力",
    description: "评论触发 + 转发理由 + 收藏引导信号",
    defaultWeight: 0.05,
  },
  product_demo_quality: {
    key: "product_demo_quality",
    source: "heuristic",
    label: "产品演示力",
    description: "产品描述质量：具体功能 + 时间量化 + 免费强调",
    defaultWeight: 0.03,
  },
  emotional_trigger_density: {
    key: "emotional_trigger_density",
    source: "heuristic",
    label: "情绪触发密度",
    description: "情绪强调密度：感叹语气/夸张副词 + 位置权重",
    defaultWeight: 0.02,
  },

  // Layer 2 – LLM (total weight 0.25)
  emotional_arc: {
    key: "emotional_arc",
    source: "llm",
    label: "情感弧线",
    description: "情感起伏张力：焦虑、好奇、共鸣、愤怒等高潮点",
    defaultWeight: 0.07,
  },
  topic_relevance: {
    key: "topic_relevance",
    source: "llm",
    label: "话题热度",
    description: "与当前热点话题的关联度",
    defaultWeight: 0.06,
  },
  audience_match: {
    key: "audience_match",
    source: "llm",
    label: "受众匹配",
    description: "目标受众在抖音的活跃度与规模，及 5A 阶段匹配",
    defaultWeight: 0.06,
  },
  content_originality: {
    key: "content_originality",
    source: "llm",
    label: "内容原创",
    description: "相比同类内容的差异化程度",
    defaultWeight: 0.06,
  },

  // Layer 3 – Historical (total weight 0.18)
  category_baseline: {
    key: "category_baseline",
    source: "historical",
    label: "同类基准",
    description: "同类已复盘内容的历史平均表现",
    defaultWeight: 0.10,
  },
  account_momentum: {
    key: "account_momentum",
    source: "historical",
    label: "账号势能",
    description: "近期偏差趋势 + 历史峰值 vs 近期均值对比（防被历史高点误导）",
    defaultWeight: 0.08,
  },

  // Layer 4 – Knowledge (total weight 0.19)
  traffic_pool_fitness: {
    key: "traffic_pool_fitness",
    source: "knowledge",
    label: "流量池适配",
    description: "对抖音流量池各级核心指标的适配度",
    defaultWeight: 0.05,
  },
  content_tool_combo: {
    key: "content_tool_combo",
    source: "knowledge",
    label: "产品组合力",
    description: "产品组合：主推产品 + 搭配对象的多工具引用",
    defaultWeight: 0.04,
  },
  hashtag_strategy_score: {
    key: "hashtag_strategy_score",
    source: "knowledge",
    label: "话题策略",
    description: "4 层话题词完整度：身份标签 → 内容属性 → 热点/功能 → 情感共鸣",
    defaultWeight: 0.03,
  },
  long_tail_value: {
    key: "long_tail_value",
    source: "knowledge",
    label: "长效价值",
    description: "长效价值：步骤/清单/对比等可反复查阅的内容信号",
    defaultWeight: 0.04,
  },
  platform_compliance: {
    key: "platform_compliance",
    source: "knowledge",
    label: "合规风险",
    description: "平台禁用词检测 + 广告法合规（反向因子：高分 = 高风险）",
    defaultWeight: 0.03,
  },
};

/** All factor keys in display order */
export const ALL_FACTOR_KEYS: ScoringFactorKey[] = [
  "hook_strength",
  "title_formula_power",
  "narrative_structure",
  "completion_risk",
  "interaction_potential",
  "product_demo_quality",
  "emotional_trigger_density",
  "emotional_arc",
  "topic_relevance",
  "audience_match",
  "content_originality",
  "category_baseline",
  "account_momentum",
  "traffic_pool_fitness",
  "content_tool_combo",
  "hashtag_strategy_score",
  "long_tail_value",
  "platform_compliance",
];

/** Group factors by source for UI display */
export const FACTOR_GROUPS: Record<FactorSource, { label: string; weightPct: string; keys: ScoringFactorKey[] }> = {
  heuristic: {
    label: "启发式因子",
    weightPct: "38%",
    keys: [
      "hook_strength", "title_formula_power", "narrative_structure",
      "completion_risk", "interaction_potential", "product_demo_quality",
      "emotional_trigger_density"
    ],
  },
  llm: {
    label: "LLM 分析",
    weightPct: "25%",
    keys: ["emotional_arc", "topic_relevance", "audience_match", "content_originality"],
  },
  historical: {
    label: "历史基准",
    weightPct: "18%",
    keys: ["category_baseline", "account_momentum"],
  },
  knowledge: {
    label: "平台知识",
    weightPct: "19%",
    keys: [
      "traffic_pool_fitness", "content_tool_combo", "hashtag_strategy_score",
      "long_tail_value", "platform_compliance"
    ],
  },
};
