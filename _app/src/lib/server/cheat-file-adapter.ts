import fs from "node:fs/promises";
import path from "node:path";
import type {
  ConfirmedPrediction,
  ContentItem,
  ContentTags,
  ObservationCandidate,
  ObservationPattern,
  ObservationStatus,
  ObservationStore,
  PostingTime,
  Project,
  ProjectCheck,
  PublishRegistration,
  RetroDraft,
  RetroMetrics,
  RetroValidationWarning,
  ScoringRule,
  ScriptOption
} from "@/lib/domain/types";
import type { CalibrationData } from "./prediction-model";
import { DEFAULT_PROJECT_ID, DEFAULT_PROJECT_ROOT, OBSERVATION_STORE_FILE, WEB_STATE_FILE } from "./config";
import { bucketContains, bucketForLikes } from "./prediction-engine";
import { ALL_FACTOR_KEYS } from "@/lib/domain/scoring-factors";
import { shortHash } from "./hash";
import { slugifyTitle, titleFromMarkdown } from "./slug";

type WebState = {
  contents?: Record<
    string,
    {
      title?: string;
      platform?: "douyin";
      createdAt?: string;
      updatedAt?: string;
      publish?: PublishRegistration;
      observationStatuses?: Record<string, "candidate" | "accepted" | "rejected">;
      contentTags?: ContentTags;
      /** Mutable posting-time assumption — see ContentItem.postingTime */
      postingTime?: PostingTime;
    }
  >;
};

const requiredEntries = [
  { label: ".cheat-state.json", relative: ".cheat-state.json", kind: "file" as const },
  { label: "scripts", relative: "scripts", kind: "directory" as const },
  { label: "predictions", relative: "predictions", kind: "directory" as const },
  { label: "retros", relative: "retros", kind: "directory" as const }
];

async function exists(filePath: string) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readText(filePath: string) {
  return fs.readFile(filePath, "utf8");
}

async function listMarkdown(dirPath: string) {
  if (!(await exists(dirPath))) return [];
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => path.join(dirPath, entry.name))
    .sort();
}

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  if (!(await exists(filePath))) return fallback;
  try {
    return JSON.parse(await readText(filePath)) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(filePath: string, value: unknown) {
  await atomicWrite(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

async function atomicWrite(filePath: string, content: string) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await fs.writeFile(tmpPath, content, "utf8");
  await fs.rename(tmpPath, filePath);
}

function projectPath(rootPath = DEFAULT_PROJECT_ROOT, relative = "") {
  return path.join(rootPath, relative);
}

function idFromPath(filePath: string) {
  const base = path.basename(filePath, ".md");
  // Strip version suffix: "content-id.v2" → "content-id", "content-id" → "content-id"
  const versionMatch = base.match(/^(.+)\.v(\d+)$/);
  return versionMatch ? versionMatch[1] : base;
}

/**
 * Extract version number from a prediction file path.
 * Returns 1 for base files, N for .vN files.
 */
function versionFromPath(filePath: string): number {
  const base = path.basename(filePath, ".md");
  const versionMatch = base.match(/\.v(\d+)$/);
  return versionMatch ? Number(versionMatch[1]) : 1;
}

function parseNumberField(text: string, field: string) {
  const match = text.match(new RegExp(`^${field}:\\s*([\\d.]+)`, "im"));
  return match ? Number(match[1]) : undefined;
}

function parseStringField(text: string, field: string) {
  const match = text.match(new RegExp(`^${field}:\\s*(.+)$`, "im"));
  return match?.[1]?.trim();
}

function parseStructured<T>(text: string, key: string): T | undefined {
  const re = new RegExp(`<!--\\s*coc:${key}\\s*([\\s\\S]*?)\\s*-->`, "m");
  const match = text.match(re);
  if (!match) return undefined;
  try {
    return JSON.parse(match[1]) as T;
  } catch {
    return undefined;
  }
}

function statusFor(item: {
  predictionPath?: string;
  retroPath?: string;
  publish?: PublishRegistration;
}) {
  if (item.retroPath) return "retro_done" as const;
  if (item.publish) {
    return new Date(item.publish.retroDueAt).getTime() <= Date.now()
      ? ("retro_due" as const)
      : ("published" as const);
  }
  if (item.predictionPath) return "predicted" as const;
  return "draft" as const;
}

function deviation(predictedCenter?: number, actualLikes?: number) {
  if (!predictedCenter || !actualLikes) return undefined;
  return Math.round(((actualLikes - predictedCenter) / predictedCenter) * 100);
}

function markdownCodeBlock(value: unknown) {
  return `\n\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\`\n`;
}

export async function ensureProject(rootPath = DEFAULT_PROJECT_ROOT) {
  await fs.mkdir(rootPath, { recursive: true });
  await fs.mkdir(projectPath(rootPath, "scripts"), { recursive: true });
  await fs.mkdir(projectPath(rootPath, "predictions"), { recursive: true });
  await fs.mkdir(projectPath(rootPath, "retros"), { recursive: true });
  const statePath = projectPath(rootPath, ".cheat-state.json");
  if (!(await exists(statePath))) {
    await writeJson(statePath, {
      name: "Cheat on Content",
      project: "cheat-on-content",
      version: 1,
      schema_version: 1,
      accounts: [{ platform: "douyin", handle: "", label: "抖音账号" }]
    });
  }
}

export async function getProject(rootPath = DEFAULT_PROJECT_ROOT): Promise<Project> {
  const now = new Date().toISOString();
  const state = await readJson<Record<string, unknown>>(projectPath(rootPath, ".cheat-state.json"), {});
  const checks: ProjectCheck[] = await Promise.all(
    requiredEntries.map(async (entry) => ({
      label: entry.label,
      path: projectPath(rootPath, entry.relative),
      kind: entry.kind,
      ok: await exists(projectPath(rootPath, entry.relative))
    }))
  );

  return {
    id: DEFAULT_PROJECT_ID,
    name: typeof state.name === "string" ? state.name : "Cheat on Content",
    rootPath,
    defaultPlatform: "douyin",
    retroWindowDays: 3,
    createdAt: now,
    updatedAt: now,
    checks
  };
}

async function getWebState(rootPath = DEFAULT_PROJECT_ROOT) {
  return readJson<WebState>(projectPath(rootPath, WEB_STATE_FILE), { contents: {} });
}

async function saveWebState(state: WebState, rootPath = DEFAULT_PROJECT_ROOT) {
  await writeJson(projectPath(rootPath, WEB_STATE_FILE), {
    ...state,
    contents: state.contents || {}
  });
}

export async function listContents(rootPath = DEFAULT_PROJECT_ROOT): Promise<ContentItem[]> {
  const state = await getWebState(rootPath);
  const scripts = await listMarkdown(projectPath(rootPath, "scripts"));
  const predictions = await listMarkdown(projectPath(rootPath, "predictions"));
  const retros = await listMarkdown(projectPath(rootPath, "retros"));

  const ids = new Set<string>([
    ...scripts.map(idFromPath),
    ...predictions.map(idFromPath),
    ...retros.map(idFromPath),
    ...Object.keys(state.contents || {})
  ]);

  const rows = await Promise.all(
    Array.from(ids).map(async (id) => {
      const scriptPath = scripts.find((filePath) => idFromPath(filePath) === id);
      const retroPath = retros.find((filePath) => idFromPath(filePath) === id);
      const scriptText = scriptPath ? await readText(scriptPath) : "";
      const retroText = retroPath ? await readText(retroPath) : "";

      // Find all prediction files for this content and use the latest version
      const allPredictionPaths = predictions
        .filter((filePath) => idFromPath(filePath) === id)
        .sort((a, b) => versionFromPath(b) - versionFromPath(a)); // newest first

      const predictionPath = allPredictionPaths[0];
      let structuredPrediction: ConfirmedPrediction | undefined;
      let predictedBucket: string | undefined;
      let predictedCenter: number | undefined;
      let confidence: ContentItem["confidence"];
      let qualityGrade: string | undefined;

      if (predictionPath) {
        const predictionText = await readText(predictionPath);
        structuredPrediction = parseStructured<ConfirmedPrediction>(predictionText, "prediction");
        predictedBucket =
          structuredPrediction?.predictedBucket || parseStringField(predictionText, "bucket");
        predictedCenter =
          structuredPrediction?.predictedCenter || parseNumberField(predictionText, "center");
        confidence =
          structuredPrediction?.confidence ||
          (parseStringField(predictionText, "confidence") as ContentItem["confidence"]);
        qualityGrade = structuredPrediction?.qualityGrade || parseStringField(predictionText, "qualityGrade");
      }

      const structuredRetro = parseStructured<RetroDraft>(retroText, "retro");
      const meta = state.contents?.[id];

      const title =
        structuredPrediction?.title ||
        structuredRetro?.title ||
        meta?.title ||
        (scriptText ? titleFromMarkdown(scriptText, id) : id);
      const actualLikes =
        structuredRetro?.metrics.likes || parseNumberField(retroText, "likes");
      const bucketHit =
        structuredRetro?.bucketHit ??
        (predictedBucket && actualLikes ? bucketContains(predictedBucket, actualLikes) : undefined);
      const publish = meta?.publish;

      return {
        id,
        title,
        platform: "douyin" as const,
        contentForm: "short_video" as const,
        status: statusFor({ predictionPath, retroPath, publish }),
        scriptPath,
        predictionPath,
        retroPath,
        publishUrl: publish?.url,
        publishedAt: publish?.publishedAt,
        retroDueAt: publish?.retroDueAt,
        predictedBucket,
        predictedCenter,
        actualLikes,
        deviationPct: deviation(predictedCenter, actualLikes),
        bucketHit,
        confidence,
        qualityGrade,
        contentTags: meta?.contentTags,
        // Posting time: web state (mutable) wins over the immutable prediction
        // value, since users can update it post-publish to reflect what really
        // happened. Falls back to the prediction's extraInputs for old records.
        postingTime: meta?.postingTime,
        createdAt: meta?.createdAt,
        updatedAt: meta?.updatedAt
      };
    })
  );

  return rows.sort((a, b) => (b.updatedAt || b.createdAt || b.id).localeCompare(a.updatedAt || a.createdAt || a.id));
}

export async function listScriptOptions(rootPath = DEFAULT_PROJECT_ROOT): Promise<ScriptOption[]> {
  const files = await listMarkdown(projectPath(rootPath, "scripts"));
  const options = await Promise.all(
    files.map(async (filePath) => {
      const text = await readText(filePath);
      const stats = await fs.stat(filePath);
      const id = idFromPath(filePath);
      return {
        id,
        title: titleFromMarkdown(text, id),
        text,
        path: filePath,
        updatedAt: stats.mtime.toISOString()
      };
    })
  );

  return options.sort((a, b) => (b.updatedAt || b.id).localeCompare(a.updatedAt || a.id));
}

export async function getContent(contentId: string, rootPath = DEFAULT_PROJECT_ROOT) {
  const contents = await listContents(rootPath);
  return contents.find((item) => item.id === contentId);
}

export async function getPrediction(contentId: string, rootPath = DEFAULT_PROJECT_ROOT) {
  // Try latest version first
  const latest = await getLatestPrediction(contentId, rootPath);
  if (latest) {
    const markdown = await readText(latest.path);
    return { markdown, data: latest.data };
  }
  return undefined;
}

/**
 * List all prediction versions for a content item.
 * Returns sorted by version number (ascending).
 */
export async function listPredictionVersions(
  contentId: string,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<Array<{ version: number; path: string; data: ConfirmedPrediction | undefined }>> {
  const versions: Array<{ version: number; path: string; data: ConfirmedPrediction | undefined }> = [];

  // Check v1 (base file)
  const v1Path = projectPath(rootPath, `predictions/${contentId}.md`);
  if (await exists(v1Path)) {
    const md = await readText(v1Path);
    versions.push({ version: 1, path: v1Path, data: parseStructured<ConfirmedPrediction>(md, "prediction") });
  }

  // Check v2, v3, ...
  let version = 2;
  while (true) {
    const vPath = projectPath(rootPath, `predictions/${contentId}.v${version}.md`);
    if (!(await exists(vPath))) break;
    const md = await readText(vPath);
    versions.push({ version, path: vPath, data: parseStructured<ConfirmedPrediction>(md, "prediction") });
    version++;
  }

  return versions;
}

/**
 * Get the latest prediction version for a content item.
 */
export async function getLatestPrediction(
  contentId: string,
  rootPath = DEFAULT_PROJECT_ROOT
) {
  const versions = await listPredictionVersions(contentId, rootPath);
  if (versions.length === 0) return undefined;
  return versions[versions.length - 1];
}

/**
 * Strip the (mutable) posting-time assumption out of an immutable prediction
 * draft. It belongs in web state, not in the audit-trail markdown — keeping
 * it out of `extraInputs` here makes the markdown reflect what's truly fixed.
 * Returns the surfaced postingTime so the caller can persist it separately.
 */
function partitionPostingTime(draft: ConfirmedPrediction): {
  immutableDraft: ConfirmedPrediction;
  postingTime?: PostingTime;
} {
  const postingTime = draft.extraInputs?.postingTime;
  if (!draft.extraInputs || postingTime == null) {
    return { immutableDraft: draft, postingTime: undefined };
  }
  const { postingTime: _strip, ...rest } = draft.extraInputs;
  const cleaned = Object.keys(rest).length > 0 ? rest : undefined;
  return {
    immutableDraft: { ...draft, extraInputs: cleaned },
    postingTime,
  };
}

export async function confirmPrediction(
  draft: ConfirmedPrediction,
  rootPath = DEFAULT_PROJECT_ROOT,
  mode: "new" | "append_version" = "new",
  baseContentId?: string
) {
  const now = new Date().toISOString();
  const contentId = slugifyTitle(draft.title, draft.scriptText);
  const state = await getWebState(rootPath);
  const { immutableDraft, postingTime } = partitionPostingTime(draft);

  if (mode === "append_version") {
    // Append version mode: write v{N}.md alongside existing v1
    // baseContentId takes priority (from URL), fallback to draft.id or slugified title
    const contentId = baseContentId || draft.contentId || slugifyTitle(draft.title, draft.scriptText);
    const v1Path = projectPath(rootPath, `predictions/${contentId}.md`);
    if (!(await exists(v1Path))) {
      throw new Error("没有找到 v1 预测，无法追加新版本。请先创建 v1 预测。");
    }

    const versions = await listPredictionVersions(contentId, rootPath);
    const nextVersion = versions.length + 1;
    const predictionPath = projectPath(rootPath, `predictions/${contentId}.v${nextVersion}.md`);

    if (await exists(predictionPath)) {
      throw new Error(`v${nextVersion} 已经存在，无法重复创建。`);
    }

    const normalizedDraft: ConfirmedPrediction = {
      ...immutableDraft,
      contentId,
      immutableConfirmed: true,
      confirmedAt: draft.confirmedAt || now,
      version: nextVersion,
      predictionPath
    };

    const predictionMarkdown = buildPredictionMarkdown(normalizedDraft);
    await atomicWrite(predictionPath, predictionMarkdown);

    state.contents = state.contents || {};
    state.contents[contentId] = {
      ...(state.contents[contentId] || {}),
      title: draft.title,
      platform: "douyin",
      createdAt: state.contents[contentId]?.createdAt || now,
      updatedAt: now,
      ...(postingTime ? { postingTime } : {})
    };
    await saveWebState(state, rootPath);

    return { contentId, predictionPath, version: nextVersion };
  }

  // Original "new" mode
  const scriptPath = projectPath(rootPath, `scripts/${contentId}.md`);
  const predictionPath = projectPath(rootPath, `predictions/${contentId}.md`);

  if (await exists(predictionPath)) {
    throw new Error("这条内容已经存在已锁定预测。如需改稿，请追加 v2，不要覆盖 v1。");
  }

  const normalizedDraft: ConfirmedPrediction = {
    ...immutableDraft,
    contentId,
    immutableConfirmed: true,
    confirmedAt: draft.confirmedAt || now,
    version: draft.version || 1,
    predictionPath
  };

  const scriptMarkdown = draft.scriptText.trim().startsWith("#")
    ? `${draft.scriptText.trim()}\n`
    : `# ${draft.title}\n\n${draft.scriptText.trim()}\n`;

  const predictionMarkdown = buildPredictionMarkdown(normalizedDraft);

  await atomicWrite(scriptPath, scriptMarkdown);
  await atomicWrite(predictionPath, predictionMarkdown);
  state.contents = state.contents || {};
  state.contents[contentId] = {
    ...(state.contents[contentId] || {}),
    title: draft.title,
    platform: "douyin",
    createdAt: state.contents[contentId]?.createdAt || now,
    updatedAt: now,
    ...(postingTime ? { postingTime } : {})
  };
  await saveWebState(state, rootPath);

  return { contentId, scriptPath, predictionPath };
}

/** Build prediction markdown from a confirmed draft. */
function buildPredictionMarkdown(draft: ConfirmedPrediction) {
  return [
    `# ${draft.title}`,
    "",
    "<!-- coc:prediction",
    JSON.stringify(draft, null, 2),
    "-->",
    "",
    "## 预测基准",
    "",
    `- 平台：抖音`,
    `- 版本：v${draft.version}`,
    `- 内容 hash：${draft.scriptHash}`,
    `- 确认时间：${draft.confirmedAt}`,
    `- 预测区间（点赞）：${draft.predictedBucket}`,
    `- 中枢估计（点赞）：${draft.predictedCenter}`,
    `- 信心：${draft.confidence}`,
    `- 模式：${draft.modelMode === "multi_factor" ? "多因素融合" : draft.modelMode === "multi_factor_degraded" ? "多因素融合（部分降级）" : "P0 降级模式"}`,
    ...(draft.llmAvailable ? [`- LLM 模型：${draft.llmModelId || "unknown"}`] : []),
    "",
    "## 评分明细",
    "",
    `- 综合：${draft.scores.composite}`,
    `- 开头吸引力：${draft.scores.hook}`,
    `- 内容结构：${draft.scores.structure}`,
    `- 互动扩散：${draft.scores.execution}`,
    ...(draft.factorScores ? [
      "",
      "### 多因素评分",
      "",
      `- 活跃因子：${draft.factorScores.activeFactorCount}/${ALL_FACTOR_KEYS.length}`,
      `- 启发式子分：${draft.factorScores.heuristicSubScore}`,
      ...(draft.factorScores.llmSubScore != null ? [`- LLM 子分：${draft.factorScores.llmSubScore}`] : []),
      ...(draft.factorScores.historicalSubScore != null ? [`- 历史子分：${draft.factorScores.historicalSubScore}`] : []),
      `- 知识子分：${draft.factorScores.knowledgeSubScore}`,
      ...(draft.factorScores.degradedFactors.length > 0
        ? [`- 降级因子：${draft.factorScores.degradedFactors.join("、")}`]
        : []),
    ] : []),
    "",
    "## 预测理由",
    "",
    ...draft.notes.map((note) => `- ${note}`),
    "",
    "## 预测依据",
    "",
    ...draft.rationales.map((item) => `- ${item}`),
    "",
    "## 抖音匹配度",
    "",
    "以下评分是基于公开经验和账号历史的代理特征，不代表平台内部算法权重；当前阶段不参与预测区间。",
    markdownCodeBlock(draft.platformFit),
    "## 关键校准假设",
    "",
    draft.calibrationHypothesis,
    "",
    "## 反事实",
    "",
    ...draft.counterfactuals.map((item) => `- ${item}`),
    "",
    "## 复盘",
    "",
    "_等待发布后手动复盘。_",
    ""
  ].join("\n");
}

export async function registerPublish(input: PublishRegistration, rootPath = DEFAULT_PROJECT_ROOT) {
  const state = await getWebState(rootPath);
  const now = new Date().toISOString();
  state.contents = state.contents || {};
  state.contents[input.contentId] = {
    ...(state.contents[input.contentId] || {}),
    publish: input,
    updatedAt: now
  };
  await saveWebState(state, rootPath);
  return input;
}

export async function saveContentTags(
  contentId: string,
  tags: ContentTags,
  rootPath = DEFAULT_PROJECT_ROOT
) {
  const state = await getWebState(rootPath);
  const now = new Date().toISOString();
  state.contents = state.contents || {};
  state.contents[contentId] = {
    ...(state.contents[contentId] || {}),
    contentTags: tags,
    updatedAt: now
  };
  await saveWebState(state, rootPath);
}

/**
 * Save the (mutable) posting-time assumption to web state. Pass undefined to
 * clear. Distinct from the immutable prediction file — this can change before,
 * during, and after publish without violating audit rules.
 */
export async function saveContentPostingTime(
  contentId: string,
  postingTime: PostingTime | undefined,
  rootPath = DEFAULT_PROJECT_ROOT
) {
  const state = await getWebState(rootPath);
  const now = new Date().toISOString();
  state.contents = state.contents || {};
  const existing = state.contents[contentId] || {};
  // Use a fresh object so deletion (undefined) actually removes the key
  // instead of just setting it to undefined.
  const next: typeof existing = { ...existing, updatedAt: now };
  if (postingTime) next.postingTime = postingTime;
  else delete next.postingTime;
  state.contents[contentId] = next;
  await saveWebState(state, rootPath);
}

export async function deleteContent(
  contentId: string,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<{ deleted: string[] }> {
  const deleted: string[] = [];

  // Delete script file
  const scriptFile = projectPath(rootPath, `scripts/${contentId}.md`);
  if (await exists(scriptFile)) {
    await fs.unlink(scriptFile);
    deleted.push(scriptFile);
  }

  // Delete all prediction versions (v1, v2, v3, ...)
  const predictionsDir = projectPath(rootPath, "predictions");
  if (await exists(predictionsDir)) {
    const entries = await fs.readdir(predictionsDir);
    for (const entry of entries) {
      const base = path.basename(entry, ".md");
      const match = base.match(/^(.+?)(?:\.v(\d+))?$/);
      if (match && match[1] === contentId) {
        const filePath = path.join(predictionsDir, entry);
        await fs.unlink(filePath);
        deleted.push(filePath);
      }
    }
  }

  // Delete retro file
  const retroFile = projectPath(rootPath, `retros/${contentId}.md`);
  if (await exists(retroFile)) {
    await fs.unlink(retroFile);
    deleted.push(retroFile);
  }

  // Remove from web state
  const state = await getWebState(rootPath);
  if (state.contents && state.contents[contentId]) {
    delete state.contents[contentId];
    await saveWebState(state, rootPath);
  }

  return { deleted };
}

export async function getRetro(
  contentId: string,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<RetroDraft | null> {
  const filePath = projectPath(rootPath, `retros/${contentId}.md`);
  if (!(await exists(filePath))) return null;
  const text = await readText(filePath);
  return parseStructured<RetroDraft>(text, "retro") ?? null;
}

export async function confirmRetro(retro: RetroDraft, rootPath = DEFAULT_PROJECT_ROOT) {
  const filePath = projectPath(rootPath, `retros/${retro.contentId}.md`);
  if (await exists(filePath)) {
    throw new Error("这条内容已经存在复盘文件。为保护审计记录，P0 不覆盖旧复盘。");
  }

  const markdown = [
    `# ${retro.title} 复盘`,
    "",
    "<!-- coc:retro",
    JSON.stringify(retro, null, 2),
    "-->",
    "",
    "## 实际表现",
    "",
    `url: ${retro.metrics.url}`,
    `likes: ${retro.metrics.likes}`,
    retro.metrics.saves == null ? "" : `saves: ${retro.metrics.saves}`,
    `comments: ${retro.metrics.comments}`,
    retro.metrics.shares == null ? "" : `shares: ${retro.metrics.shares}`,
    retro.metrics.views == null ? "" : `views: ${retro.metrics.views}`,
    retro.metrics.followersGained == null ? "" : `followers_gained: ${retro.metrics.followersGained}`,
    `captured_at: ${retro.metrics.capturedAt}`,
    `source: ${retro.metrics.source}`,
    "",
    "## 偏差结论",
    "",
    `- 预测区间：${retro.predictedBucket || "未知"}`,
    `- 实际区间：${retro.actualBucket}`,
    `- 预测区间命中：${retro.bucketHit == null ? "未知" : retro.bucketHit ? "是" : "否"}`,
    `- 中枢偏差：${retro.deviationPct == null ? "未知" : `${retro.deviationPct}%`}`,
    `- 方向判断：${retro.direction}`,
    "",
    "## 代表性评论",
    "",
    ...retro.metrics.topComments.map((comment) => `- ${comment}`),
    "",
    "## 观察候选",
    "",
    ...retro.observations.map((item) => `- [${item.status}] ${item.title}（证据：${item.evidence}）`),
    ""
  ]
    .filter((line) => line !== "")
    .join("\n");

  await atomicWrite(filePath, markdown);
  const state = await getWebState(rootPath);
  state.contents = state.contents || {};
  state.contents[retro.contentId] = {
    ...(state.contents[retro.contentId] || {}),
    updatedAt: new Date().toISOString()
  };
  await saveWebState(state, rootPath);
  return { retroPath: filePath };
}

export async function listObservations(rootPath = DEFAULT_PROJECT_ROOT): Promise<ObservationCandidate[]> {
  const files = await listMarkdown(projectPath(rootPath, "retros"));
  const store = await getObservationStore(rootPath);
  const observations: ObservationCandidate[] = [];
  for (const filePath of files) {
    const text = await readText(filePath);
    const retro = parseStructured<RetroDraft>(text, "retro");
    if (retro?.observations?.length) observations.push(...retro.observations);
  }
  // Merge store statuses
  for (const obs of observations) {
    if (store.statuses[obs.id]) {
      obs.status = store.statuses[obs.id];
    }
  }
  return observations.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function buildPublishRegistration(contentId: string, url: string, publishedAt: string): PublishRegistration {
  const published = new Date(publishedAt);
  const due = new Date(published);
  due.setDate(published.getDate() + 3);
  return {
    contentId,
    url,
    publishedAt: published.toISOString(),
    retroDueAt: due.toISOString()
  };
}

export function buildRetroDraft(
  content: ContentItem,
  metrics: Omit<RetroMetrics, "contentId" | "source" | "capturedAt"> & { source?: RetroMetrics["source"] }
): RetroDraft {
  const capturedAt = new Date().toISOString();

  // Dedup and filter empty comments
  const dedupedComments = [...new Set(
    (metrics.topComments || []).map((c) => c.trim()).filter(Boolean)
  )];

  // 主指标为点赞数（公域可见）；播放量可选，仅创作者后台能看到。
  const likes = metrics.likes;
  const comments = metrics.comments;
  const views = metrics.views;
  const validationWarnings: RetroValidationWarning[] = [];

  // Data quality checks（以点赞为主指标；收藏可高于点赞属正常，不报警）
  if (views != null && likes > views) {
    validationWarnings.push({
      field: "likes",
      message: `点赞数（${likes.toLocaleString()}）大于播放量（${views.toLocaleString()}），请检查数据。`,
      severity: "warn"
    });
  }
  if (likes > 0 && comments > likes) {
    validationWarnings.push({
      field: "comments",
      message: `评论数（${comments.toLocaleString()}）大于点赞数（${likes.toLocaleString()}），多为强争议内容，注意甄别。`,
      severity: "info"
    });
  }

  const actualBucket = bucketForLikes(likes);
  const bucketHit =
    content.predictedBucket && likes
      ? bucketContains(content.predictedBucket, likes)
      : undefined;
  const bias = deviation(content.predictedCenter, likes);

  // Deviation > 300% warning
  if (bias != null && Math.abs(bias) > 300) {
    validationWarnings.push({
      field: "likes",
      message: `点赞数与预测中枢偏差 ${Math.abs(bias)}%，建议复核数据是否准确。`,
      severity: "warn"
    });
  }

  const direction =
    bucketHit === true
      ? "hit"
      : bias == null
        ? "unknown"
        : bias > 0
          ? "underestimated"
          : "overestimated";

  const observationText =
    direction === "hit"
      ? `${content.title} 的预测区间命中，说明当前判断可作为同类内容锚点。`
      : direction === "underestimated"
        ? `${content.title} 实绩点赞高于中枢，需复查开头吸引力或评论触发是否被低估。`
        : direction === "overestimated"
          ? `${content.title} 实绩点赞低于中枢，需复查完播风险或受众理解成本。`
          : `${content.title} 已完成复盘，但预测基准不足，需要人工补充判断。`;

  return {
    contentId: content.id,
    title: content.title,
    metrics: {
      ...metrics,
      topComments: dedupedComments,
      contentId: content.id,
      source: metrics.source || "manual",
      capturedAt
    },
    predictedBucket: content.predictedBucket,
    predictedCenter: content.predictedCenter,
    actualBucket,
    bucketHit,
    deviationPct: bias,
    direction,
    verified:
      direction === "hit" || direction === "underestimated"
        ? ["开头钩子或选题价值对点赞有正向贡献。"]
        : [],
    overturned:
      direction === "overestimated"
        ? ["预测中枢偏高，可能低估了完播风险或受众范围限制。"]
        : [],
    observations: [
      {
        id: `obs-${shortHash(`${content.id}:${capturedAt}`)}`,
        title: observationText,
        sourceContentId: content.id,
        sourceTitle: content.title,
        evidence:
          bias == null
            ? `实绩 ${likes} 点赞，预测基准不足`
            : `实绩 ${likes} 点赞，中枢偏差 ${bias}%`,
        status: "candidate",
        createdAt: capturedAt
      }
    ],
    validationWarnings: validationWarnings.length > 0 ? validationWarnings : undefined
  };
}

/* ------------------------------------------------------------------ */
/* Observation Store (Layer 2: Patterns, Layer 3: Scoring Rules)       */
/* ------------------------------------------------------------------ */

const EMPTY_OBSERVATION_STORE: ObservationStore = {
  statuses: {},
  patterns: [],
  rules: []
};

export async function getObservationStore(
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<ObservationStore> {
  return readJson<ObservationStore>(
    projectPath(rootPath, OBSERVATION_STORE_FILE),
    EMPTY_OBSERVATION_STORE
  );
}

async function saveObservationStore(
  store: ObservationStore,
  rootPath = DEFAULT_PROJECT_ROOT
) {
  await writeJson(projectPath(rootPath, OBSERVATION_STORE_FILE), store);
}

export async function updateObservationStatus(
  observationId: string,
  status: ObservationStatus,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<ObservationStore> {
  const store = await getObservationStore(rootPath);
  store.statuses[observationId] = status;
  await saveObservationStore(store, rootPath);
  return store;
}

export async function promoteToPattern(
  observationIds: string[],
  title: string,
  description: string,
  direction: ObservationPattern["direction"],
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<ObservationPattern> {
  const store = await getObservationStore(rootPath);
  const observations = await listObservations(rootPath);
  const selected = observations.filter((o) => observationIds.includes(o.id));
  const now = new Date().toISOString();
  const pattern: ObservationPattern = {
    id: `pat-${shortHash(`${title}:${now}`)}`,
    title,
    description,
    sourceObservationIds: observationIds,
    sampleCount: new Set(selected.map((o) => o.sourceContentId)).size,
    direction,
    createdAt: now
  };
  store.patterns.push(pattern);
  // Mark promoted observations as accepted if not already
  for (const id of observationIds) {
    if (store.statuses[id] !== "accepted") {
      store.statuses[id] = "accepted";
    }
  }
  await saveObservationStore(store, rootPath);
  return pattern;
}

export async function promoteToRule(
  patternIds: string[],
  name: string,
  dimension: ScoringRule["dimension"],
  weightAdjustment: number,
  condition: string,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<ScoringRule> {
  const store = await getObservationStore(rootPath);
  const now = new Date().toISOString();
  const rule: ScoringRule = {
    id: `rule-${shortHash(`${name}:${now}`)}`,
    name,
    dimension,
    weightAdjustment,
    condition,
    sourcePatternIds: patternIds,
    createdAt: now,
    active: true
  };
  store.rules.push(rule);
  // Mark promoted patterns
  for (const pat of store.patterns) {
    if (patternIds.includes(pat.id)) {
      pat.promotedAt = now;
    }
  }
  await saveObservationStore(store, rootPath);
  return rule;
}

export async function listPatterns(
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<ObservationPattern[]> {
  const store = await getObservationStore(rootPath);
  return store.patterns.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listRules(
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<ScoringRule[]> {
  const store = await getObservationStore(rootPath);
  return store.rules.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function toggleRuleActive(
  ruleId: string,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<ScoringRule | undefined> {
  const store = await getObservationStore(rootPath);
  const rule = store.rules.find((r) => r.id === ruleId);
  if (!rule) return undefined;
  rule.active = !rule.active;
  await saveObservationStore(store, rootPath);
  return rule;
}

/* ------------------------------------------------------------------ */
/* Calibration: build from historical retros + scoring rules           */
/* ------------------------------------------------------------------ */

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export async function buildCalibrationData(
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<CalibrationData> {
  const contents = await listContents(rootPath);
  const store = await getObservationStore(rootPath);

  const retroed = contents.filter((c) => c.status === "retro_done");
  const deviations = retroed
    .map((c) => c.deviationPct)
    .filter((d): d is number => d != null);
  const hits = retroed.filter((c) => c.bucketHit === true).length;

  const directionCounts: Record<string, number> = {};
  for (const filePath of await listMarkdown(projectPath(rootPath, "retros"))) {
    const text = await readText(filePath);
    const retro = parseStructured<RetroDraft>(text, "retro");
    if (retro?.direction) {
      directionCounts[retro.direction] = (directionCounts[retro.direction] || 0) + 1;
    }
  }

  const activeRules = store.rules.filter((r) => r.active);

  return {
    sampleSize: retroed.length,
    // Mean is kept for display only — it's badly skewed by single outliers
    // (one 1365% retro will dominate). Use medianDeviationPct for any decision
    // that needs to be robust.
    avgDeviationPct: deviations.length
      ? deviations.reduce((sum, d) => sum + d, 0) / deviations.length
      : 0,
    medianDeviationPct: median(deviations),
    bucketHitRate: retroed.length > 0 ? hits / retroed.length : 0,
    directionCounts,
    activeRules
  };
}
