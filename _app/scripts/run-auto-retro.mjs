#!/usr/bin/env node

/**
 * Standalone cron script: checks for retro_due content and runs auto-retro.
 *
 * Usage:
 *   node scripts/run-auto-retro.mjs
 *   node scripts/run-auto-retro.mjs --content-id <id>
 *
 * Environment:
 *   CHEAT_ON_CONTENT_ROOT  – data project root (default: ~/CheatOnContent)
 *
 * Cron example (run daily at 10 AM):
 *   0 10 * * * cd ~/cheat-on-content-web-ui && node scripts/run-auto-retro.mjs >> /tmp/auto-retro.log 2>&1
 *
 * Playwright resolution order:
 *   1. PLAYWRIGHT_MODULE_PATH env var (absolute path to an installed playwright module)
 *   2. Project's own `playwright` / `playwright-core` dependency
 */

import { createRequire } from "node:module";
import os from "node:os";

const require = createRequire(import.meta.url);

const DATA_ROOT = process.env.CHEAT_ON_CONTENT_ROOT || path.join(os.homedir(), "CheatOnContent");

// ---- Helpers (inline to avoid Next.js dependency) ----
import fs from "node:fs/promises";
import path from "node:path";

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function listMarkdown(dirPath) {
  if (!(await exists(dirPath))) return [];
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .map((e) => path.join(dirPath, e.name))
    .sort();
}

function idFromPath(p) { return path.basename(p, ".md"); }

async function listRetroDue() {
  const state = await readJson(path.join(DATA_ROOT, ".coc-web-state.json"), { contents: {} });
  const retroFiles = await listMarkdown(path.join(DATA_ROOT, "retros"));
  const retroIds = new Set(retroFiles.map(idFromPath));

  const due = [];
  for (const [id, meta] of Object.entries(state.contents || {})) {
    if (!meta?.publish) continue;
    if (retroIds.has(id)) continue; // already retroed
    const dueAt = new Date(meta.publish.retroDueAt);
    if (dueAt.getTime() <= Date.now()) {
      due.push({ id, url: meta.publish.url, title: meta.title || id });
    }
  }
  return due;
}

// ---- Scraper ----
function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE_PATH?.trim(),
    "playwright",
    "playwright-core"
  ].filter(Boolean);

  const errors = [];
  for (const id of candidates) {
    try {
      return require(id);
    } catch (err) {
      errors.push(`${id}: ${err?.message || err}`);
    }
  }

  throw new Error(
    "未找到 Playwright，无法自动复盘。请在项目内安装（npm install playwright 并执行 npx playwright install chromium），" +
      "或设置环境变量 PLAYWRIGHT_MODULE_PATH 指向已安装的 playwright 模块。" +
      `（尝试过：${errors.join("；") || "无候选"}）`
  );
}

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseNumber(text) {
  const cleaned = text.replace(/[,\s]/g, "");
  if (!cleaned) return 0;
  if (cleaned.includes("亿")) return Math.round((parseFloat(cleaned.replace("亿", "")) || 0) * 1e8);
  if (cleaned.includes("万") || cleaned.includes("w")) return Math.round((parseFloat(cleaned.replace(/[万w]/gi, "")) || 0) * 1e4);
  return parseInt(cleaned, 10) || 0;
}

async function scrapeDouyin(url) {
  const pw = loadPlaywright();
  const browser = await pw.chromium.launch({ headless: true });

  try {
    const ctx = await browser.newContext({
      userAgent: UA,
      viewport: { width: 1280, height: 800 },
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai"
    });
    const page = await ctx.newPage();

    try {
      try {
        await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
      } catch {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 });
      }

      await page.waitForTimeout(3_000);

      // 主指标=点赞。按「标签→数字」抓点赞/收藏/评论/转发，匹配不到再退回操作栏顺序。
      const raw = await page.evaluate(() => {
        const NUM = /[\d.]+\s*[万亿wW]?/;
        const NUM_ONLY = /^[\d.]+\s*[万亿wW]?$/;
        const pickNear = (el) => {
          const cands = [el.textContent, el.nextElementSibling?.textContent, el.previousElementSibling?.textContent, el.parentElement?.textContent];
          for (const t of cands) { const m = t?.match(NUM); if (m) return m[0].trim(); }
          return undefined;
        };
        const byLabel = (kws) => {
          for (const el of document.querySelectorAll("[aria-label],[title],[class]")) {
            const meta = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`;
            if (kws.some((k) => meta.includes(k))) { const n = pickNear(el); if (n) return n; }
          }
          return undefined;
        };
        // Collect one number per leaf node so adjacent counts don't merge into
        // a single token (container textContent turns "128"+"1.4万" into
        // "1281.4万", mis-parsed as ~12.8M).
        const bar = document.querySelector('[class*="action"],[class*="Action"],[class*="interact"],[class*="Interact"]');
        const barNumbers = [];
        if (bar) {
          for (const el of bar.querySelectorAll("*")) {
            if (el.children.length > 0) continue;
            const t = el.textContent?.trim();
            if (t && NUM_ONLY.test(t)) barNumbers.push(t);
          }
        }
        return {
          likes: byLabel(["点赞", "赞"]),
          saves: byLabel(["收藏"]),
          comments: byLabel(["评论"]),
          shares: byLabel(["分享", "转发"]),
          barNumbers
        };
      });

      const topComments = await page.evaluate(() => {
        const comments = [];
        const els = document.querySelectorAll('[class*="comment"], [class*="Comment"]');
        for (const el of els) {
          const t = el.textContent?.trim();
          if (t && t.length > 3 && t.length < 200) comments.push(t);
        }
        return [...new Set(comments)].slice(0, 5);
      });

      const p = (s) => (s ? parseNumber(s) : 0);
      const bar = (raw.barNumbers || []).map(parseNumber).filter((n) => n > 0);
      const likes = p(raw.likes) || bar[0] || 0;
      const comments = p(raw.comments) || bar[1] || 0;
      const saves = p(raw.saves) || bar[2] || 0;
      const shares = p(raw.shares) || bar[3] || 0;

      return {
        likes,
        comments,
        saves: saves > 0 ? saves : undefined,
        shares: shares > 0 ? shares : undefined,
        topComments
      };
    } finally {
      await page.close();
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

function bucketForLikes(likes) {
  // 对齐抖音流量池阶梯，按 ~3% 赞播比折算（见 prediction-engine.ts 注释）
  const buckets = [
    { bucket: "<100", min: 0, max: 99 },
    { bucket: "100-1k", min: 100, max: 999 },
    { bucket: "1k-5k", min: 1000, max: 4999 },
    { bucket: "5k-2w", min: 5000, max: 19999 },
    { bucket: "2w-10w", min: 20000, max: 99999 },
    { bucket: ">10w", min: 100000, max: Infinity }
  ];
  return buckets.find((b) => likes >= b.min && likes <= b.max)?.bucket || ">10w";
}

function parseStructured(text, key) {
  const re = new RegExp(`<!--\\s*coc:${key}\\s*([\\s\\S]*?)\\s*-->`, "m");
  const m = text.match(re);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

function shortHash(input) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36).slice(0, 6);
}

async function writeRetro(content, data) {
  const capturedAt = new Date().toISOString();
  const actualBucket = bucketForLikes(data.likes);

  // Read prediction for reference
  let predictedBucket, predictedCenter;
  const predPath = path.join(DATA_ROOT, "predictions", `${content.id}.md`);
  if (await exists(predPath)) {
    const text = await fs.readFile(predPath, "utf8");
    const pred = parseStructured(text, "prediction");
    if (pred) {
      predictedBucket = pred.predictedBucket;
      predictedCenter = pred.predictedCenter;
    }
  }

  const bucketHit = predictedBucket
    ? data.likes >= getBucketRange(predictedBucket).min && data.likes <= getBucketRange(predictedBucket).max
    : undefined;

  const bias = predictedCenter
    ? Math.round(((data.likes - predictedCenter) / predictedCenter) * 100)
    : undefined;

  const direction = bucketHit === true
    ? "hit"
    : bias == null ? "unknown"
    : bias > 0 ? "underestimated"
    : "overestimated";

  const observationText =
    direction === "hit"
      ? `${content.title} 的预测区间命中，说明当前判断可作为同类内容锚点。`
      : direction === "underestimated"
        ? `${content.title} 实绩点赞高于中枢，需复查开头吸引力或评论触发是否被低估。`
        : direction === "overestimated"
          ? `${content.title} 实绩点赞低于中枢，需复查完播风险或受众理解成本。`
          : `${content.title} 已完成复盘，但预测基准不足。`;

  const observations = [{
    id: `obs-${shortHash(`${content.id}:${capturedAt}`)}`,
    title: observationText,
    sourceContentId: content.id,
    sourceTitle: content.title,
    evidence: bias == null
      ? `实绩 ${data.likes} 点赞，预测基准不足`
      : `实绩 ${data.likes} 点赞，中枢偏差 ${bias}%`,
    status: "candidate",
    createdAt: capturedAt
  }];

  const retro = {
    contentId: content.id,
    title: content.title,
    metrics: {
      contentId: content.id,
      url: content.url,
      likes: data.likes,
      saves: data.saves,
      comments: data.comments,
      shares: data.shares,
      source: "auto",
      capturedAt,
      topComments: data.topComments || [],
      followersGained: undefined,
      subjectiveNote: undefined
    },
    predictedBucket,
    predictedCenter,
    actualBucket,
    bucketHit,
    deviationPct: bias,
    direction,
    verified: direction === "hit" || direction === "underestimated"
      ? ["开头钩子或选题价值对点赞有正向贡献。"]
      : [],
    overturned: direction === "overestimated"
      ? ["预测中枢偏高，可能低估了完播风险或受众范围限制。"]
      : [],
    observations
  };

  const retroMarkdown = [
    `# ${content.title} 复盘`,
    "",
    "<!-- coc:retro",
    JSON.stringify(retro, null, 2),
    "-->",
    "",
    "## 实际表现",
    "",
    `url: ${content.url}`,
    `likes: ${data.likes}`,
    data.saves != null ? `saves: ${data.saves}` : "",
    `comments: ${data.comments}`,
    data.shares != null ? `shares: ${data.shares}` : "",
    `captured_at: ${capturedAt}`,
    `source: auto`,
    "",
    "## 偏差结论",
    "",
    `- 预测区间（点赞）：${predictedBucket || "未知"}`,
    `- 实际区间（点赞）：${actualBucket}`,
    `- 预测区间命中：${bucketHit == null ? "未知" : bucketHit ? "是" : "否"}`,
    `- 中枢偏差：${bias == null ? "未知" : `${bias}%`}`,
    `- 方向判断：${direction}`,
    "",
    "## 代表性评论",
    "",
    ...(data.topComments || []).map((c) => `- ${c}`),
    "",
    "## 观察候选",
    "",
    ...observations.map((o) => `- [${o.status}] ${o.title}（证据：${o.evidence}）`),
    ""
  ].filter((l) => l !== "").join("\n");

  const retroPath = path.join(DATA_ROOT, "retros", `${content.id}.md`);
  await fs.writeFile(retroPath, retroMarkdown, "utf8");
  return retro;
}

function getBucketRange(bucket) {
  const map = {
    "<100": { min: 0, max: 99 },
    "100-1k": { min: 100, max: 999 },
    "1k-5k": { min: 1000, max: 4999 },
    "5k-2w": { min: 5000, max: 19999 },
    "2w-10w": { min: 20000, max: 99999 },
    ">10w": { min: 100000, max: Infinity }
  };
  return map[bucket] || { min: 0, max: Infinity };
}

// ---- Main ----
const contentId = process.argv.includes("--content-id")
  ? process.argv[process.argv.indexOf("--content-id") + 1]
  : null;

async function main() {
  const due = await listRetroDue();
  const targets = contentId ? due.filter((c) => c.id === contentId) : due;

  if (!targets.length) {
    console.log(`[${new Date().toISOString()}] 无待复盘内容 (retro_due=0)`);
    return;
  }

  console.log(`[${new Date().toISOString()}] 开始自动复盘 ${targets.length} 条内容`);

  for (const content of targets) {
    console.log(`  → [${content.id}] ${content.title}`);
    try {
      const data = await scrapeDouyin(content.url);
      if (!data.likes) {
        console.log(`    ✗ 未能获取点赞数据`);
        continue;
      }
      await writeRetro(content, data);
      console.log(`    ✓ 点赞:${data.likes} 收藏:${data.saves ?? "-"} 评论:${data.comments}`);
    } catch (err) {
      console.log(`    ✗ ${err.message}`);
    }
  }

  console.log(`[${new Date().toISOString()}] 完成`);
}

main().catch(console.error);
