import type { FactorConfig, MultiFactorScore, ScoringFactorKey } from "./scoring-factors";

export type RuleDimension =
  | "hook"
  | "structure"
  | "execution"
  | "composite"
  | ScoringFactorKey;

export type Platform = "douyin";
export type Confidence = "low" | "medium" | "high";

export type ContentStatus =
  | "draft"
  | "predicted"
  | "published"
  | "retro_due"
  | "retro_done";

export type ContentTopicType = "tutorial" | "review" | "opinion" | "case" | "list" | "controversy";
export type ContentStructureType = "result_first" | "pain_point" | "contrast" | "story" | "step_by_step";
export type ContentGoal = "growth" | "conversion" | "interaction" | "brand" | "education";

export type ContentTags = {
  topicType?: ContentTopicType;
  structureType?: ContentStructureType;
  goal?: ContentGoal;
};

export const TOPIC_TYPE_LABELS: Record<ContentTopicType, string> = {
  tutorial: "教程/方法",
  review: "测评/体验",
  opinion: "观点/评论",
  case: "案例/复盘",
  list: "清单/合集",
  controversy: "争议/冲突"
};

export const STRUCTURE_TYPE_LABELS: Record<ContentStructureType, string> = {
  result_first: "结果前置",
  pain_point: "痛点切入",
  contrast: "对比反差",
  story: "故事叙述",
  step_by_step: "步骤引导"
};

export const GOAL_LABELS: Record<ContentGoal, string> = {
  growth: "涨粉增长",
  conversion: "转化变现",
  interaction: "互动评论",
  brand: "品牌曝光",
  education: "知识教育"
};

export type Project = {
  id: string;
  name: string;
  rootPath: string;
  defaultPlatform: Platform;
  retroWindowDays: 3;
  createdAt: string;
  updatedAt: string;
  checks: ProjectCheck[];
};

export type ProjectCheck = {
  label: string;
  path: string;
  ok: boolean;
  kind: "file" | "directory";
};

export type ContentItem = {
  id: string;
  title: string;
  platform: Platform;
  contentForm: "short_video";
  status: ContentStatus;
  scriptPath?: string;
  predictionPath?: string;
  retroPath?: string;
  publishUrl?: string;
  publishedAt?: string;
  retroDueAt?: string;
  predictedBucket?: string;
  predictedCenter?: number;
  /** 实际点赞数（主指标，公域可见） */
  actualLikes?: number;
  deviationPct?: number;
  bucketHit?: boolean;
  confidence?: Confidence;
  /** 脚本质量评级 A/B/C/D — 从预测数据中提取 */
  qualityGrade?: string;
  createdAt?: string;
  updatedAt?: string;
  /** Manual content tags — stored in web state, not in prediction markdown */
  contentTags?: ContentTags;
  /**
   * Posting-time assumption — stored in web state, not in immutable prediction.
   * It's a prediction *assumption* (what time of day the user thinks they'll
   * post), not a commitment, so it stays mutable after lock and is updated
   * again at publish time.
   */
  postingTime?: PostingTime;
};

export type ScriptOption = {
  id: string;
  title: string;
  text: string;
  path: string;
  updatedAt?: string;
};

export type DouyinFeatureKey =
  | "hook_3s"
  | "completion_risk"
  | "comment_trigger"
  | "share_identity"
  | "replay_value"
  | "breakout_potential";

export type DouyinPlatformFit = {
  platform: "douyin";
  confidence: Confidence;
  features: Record<DouyinFeatureKey, number>;
  summary: string;
  risks: string[];
  suggestions: string[];
  affectsBucket: false;
};

export type PostingTime = "morning" | "noon" | "evening" | "night";

export const POSTING_TIME_LABELS: Record<PostingTime, string> = {
  morning: "早高峰 7-9 点",
  noon: "午间 12-13 点",
  evening: "晚高峰 18-22 点",
  night: "深夜 22-24 点",
};

export type ExtraInputs = {
  /** 计划使用的标题（独立于脚本首行） */
  title?: string;
  /** 计划使用的话题词 / Hashtag（3-5 个） */
  hashtags?: string[];
  /** 计划发布时间段 */
  postingTime?: PostingTime;
};

export type PredictionDraft = {
  id: string;
  contentId: string;
  title: string;
  platform: "douyin";
  scriptText: string;
  /** 用户额外输入的标题/话题词/发布时间 */
  extraInputs?: ExtraInputs;
  /** 脚本质量评级 A/B/C/D */
  qualityGrade?: string;
  scriptHash: string;
  scores: Record<"hook" | "structure" | "execution" | "composite", number>;
  predictedBucket: string;
  predictedCenter: number;
  probabilityDistribution: Record<string, number>;
  anchors: Array<{
    title: string;
    composite: number;
    actualBucket?: string;
    note: string;
  }>;
  confidence: Confidence;
  platformFit: DouyinPlatformFit;
  notes: string[];
  rationales: string[];
  counterfactuals: string[];
  calibrationHypothesis: string;
  immutableConfirmed: false;
  modelMode: "p0_mock" | "multi_factor" | "multi_factor_degraded";
  factorScores?: MultiFactorScore;
  factorConfig?: FactorConfig[];
  llmAvailable?: boolean;
  llmModelId?: string;
  /** Calibration metadata — populated when historical rules are applied */
  calibrationApplied?: CalibrationApplied;
  /** 未被评估但显著影响实际点赞/播放的因素 */
  unevaluatedFactors?: string[];
};

export type ConfirmedPrediction = Omit<
  PredictionDraft,
  "immutableConfirmed"
> & {
  immutableConfirmed: true;
  confirmedAt: string;
  version: number;
  predictionPath: string;
};

export type PublishRegistration = {
  contentId: string;
  url: string;
  publishedAt: string;
  retroDueAt: string;
};

export type RetroMetrics = {
  contentId: string;
  url: string;
  /** 点赞数：主指标，公域可见，预测与偏差都以它为准 */
  likes: number;
  /** 收藏数：辅助指标，对工具类内容尤其重要（常高于点赞） */
  saves?: number;
  comments: number;
  shares?: number;
  /** 播放量：可选，仅创作者后台可见，不参与命中/偏差计算 */
  views?: number;
  followersGained?: number;
  topComments: string[];
  subjectiveNote?: string;
  source: "manual" | "auto_scrape";
  capturedAt: string;
};

export type CalibrationApplied = {
  sampleSize: number;
  bucketHitRate: number;
  avgDeviationPct: number;
  /** Median deviation across retros — robust to outliers, used to shift center */
  medianDeviationPct: number;
  /**
   * Predicted-center shift driven by historical bias.
   * `before` is the raw model output; `after` is what the user sees.
   * Absent when the shift was skipped (sample too small or bias too small).
   */
  centerShift?: {
    before: number;
    after: number;
    /** Bucket before shift, for display */
    bucketBefore: string;
    /** Bucket after shift, for display */
    bucketAfter: string;
    /** Human-readable explanation */
    reason: string;
  };
  appliedRules: Array<{
    id: string;
    name: string;
    dimension: string;
    weightAdjustment: number;
    condition: string;
  }>;
};

export type RetroValidationWarning = {
  field: string;
  message: string;
  severity: "info" | "warn";
};

export type RetroDraft = {
  contentId: string;
  title: string;
  metrics: RetroMetrics;
  predictedBucket?: string;
  predictedCenter?: number;
  actualBucket: string;
  bucketHit?: boolean;
  deviationPct?: number;
  direction: "hit" | "overestimated" | "underestimated" | "unknown";
  verified: string[];
  overturned: string[];
  observations: ObservationCandidate[];
  /** Data quality warnings — informational, do not block submission */
  validationWarnings?: RetroValidationWarning[];
};

export type ObservationStatus = "candidate" | "accepted" | "rejected";

export type ObservationCandidate = {
  id: string;
  title: string;
  sourceContentId: string;
  sourceTitle: string;
  evidence: string;
  status: ObservationStatus;
  createdAt: string;
};

export type ObservationPattern = {
  id: string;
  title: string;
  description: string;
  /** IDs of accepted observations that contributed to this pattern */
  sourceObservationIds: string[];
  /** Number of distinct content samples supporting this pattern */
  sampleCount: number;
  direction: "positive" | "negative" | "neutral";
  createdAt: string;
  promotedAt?: string;
};

export type ScoringRule = {
  id: string;
  /** Human-readable rule name */
  name: string;
  /**
   * Which scoring dimension this rule affects. Legacy aliases (hook/structure
   * /execution) target the rolled-up 4-dimension view; composite adjusts the
   * fused score directly; any ScoringFactorKey targets one of the 16 factors,
   * after which fusion is re-run.
   */
  dimension: RuleDimension;
  /** Weight multiplier: positive = boost, negative = penalty */
  weightAdjustment: number;
  /** Condition description */
  condition: string;
  /** Source pattern IDs */
  sourcePatternIds: string[];
  createdAt: string;
  active: boolean;
};

export type ObservationStore = {
  /** Per-observation status overrides (id -> status) */
  statuses: Record<string, ObservationStatus>;
  patterns: ObservationPattern[];
  rules: ScoringRule[];
};

export type P0Metrics = {
  total: number;
  predictionCompletionRate?: number;
  publishRegistrationRate?: number;
  retroCompletionRate?: number;
  bucketHitRate?: number;
  centerBias?: number;
};
