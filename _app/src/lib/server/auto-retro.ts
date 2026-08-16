/**
 * Auto-retro: Browser-based Douyin data scraper.
 *
 * Playwright is resolved at runtime as an optional dependency. Resolution order:
 *   1. PLAYWRIGHT_MODULE_PATH env var — absolute path to an installed `playwright` module.
 *   2. The project's own `playwright` / `playwright-core` dependency (standard node resolution).
 *
 * Auto-retro is optional: if Playwright is not installed the scraper throws a clear,
 * actionable error instead of crashing the app, and manual retro keeps working.
 */

import { getPlaywrightModulePath } from "@/lib/server/config";
import type { RetroMetrics } from "@/lib/domain/types";

const DOUYIN_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export type ScrapedDouyinData = {
  /** 点赞数：主指标 */
  likes: number;
  /** 收藏数：辅助指标 */
  saves?: number;
  comments: number;
  shares?: number;
  title?: string;
  topComments: string[];
  error?: string;
  partial: boolean;
};

type PlaywrightAPI = {
  chromium: {
    launch: (opts: { headless: boolean }) => Promise<{
      newContext: (opts: { userAgent: string; viewport: { width: number; height: number }; locale: string; timezoneId: string }) => Promise<{
        newPage: () => Promise<{
          goto: (url: string, opts?: { waitUntil?: string; timeout?: number }) => Promise<void>;
          waitForTimeout: (ms: number) => Promise<void>;
          title: () => Promise<string>;
          $$: (selector: string) => Promise<Array<{ textContent: () => Promise<string | null> }>>;
          $: (selector: string) => Promise<{ textContent: () => Promise<string | null> } | null>;
          evaluate: <T>(fn: (...args: unknown[]) => T) => Promise<T>;
          close: () => Promise<void>;
        }>;
        close: () => Promise<void>;
      }>;
      close: () => Promise<void>;
    }>;
  };
};

// Use a runtime-resolved require so the bundler does not try to statically
// analyze (and warn about) the dynamic Playwright import, and so Playwright is
// never bundled into the Next build.
const runtimeRequire: NodeRequire = eval("require");

async function getPlaywright(): Promise<PlaywrightAPI> {
  const candidates = [
    getPlaywrightModulePath(), // explicit env override (absolute path)
    "playwright", // project dependency
    "playwright-core" // lighter fallback
  ].filter((c): c is string => Boolean(c));

  const errors: string[] = [];
  for (const id of candidates) {
    try {
      return runtimeRequire(id) as PlaywrightAPI;
    } catch (err) {
      errors.push(`${id}: ${(err as Error).message}`);
    }
  }

  throw new Error(
    "未找到 Playwright，无法自动复盘。请在项目内安装（npm install playwright 并执行 npx playwright install chromium），" +
      "或设置环境变量 PLAYWRIGHT_MODULE_PATH 指向已安装的 playwright 模块。" +
      `（尝试过：${errors.join("；") || "无候选"}）`
  );
}

export function parseDouyinNumber(text: string): number {
  const cleaned = text.replace(/[,\s]/g, "");
  if (!cleaned) return 0;

  if (cleaned.includes("亿")) {
    const num = parseFloat(cleaned.replace("亿", ""));
    return isNaN(num) ? 0 : Math.round(num * 100_000_000);
  }
  if (cleaned.includes("万") || cleaned.includes("w")) {
    const num = parseFloat(cleaned.replace(/[万w]/gi, ""));
    return isNaN(num) ? 0 : Math.round(num * 10_000);
  }
  const num = parseInt(cleaned, 10);
  return isNaN(num) ? 0 : num;
}

/** Raw, pre-parsed stats extracted from the page DOM. */
export type RawStats = {
  /** Numbers found next to an explicit 点赞/收藏/评论/分享 label. */
  labeled: { likes?: string; saves?: string; comments?: string; shares?: string };
  /** Ordered numbers from the action bar (likes → comments → saves → shares). */
  barNumbers: string[];
};

/**
 * Extract the body of a single Douyin comment from its rendered innerText.
 *
 * Layout per `[data-e2e="comment-item"]`:
 *   line 1   nickname (or "..." when truncated)
 *   line 2   "..."  ← CSS ellipsis decoration
 *   ...      comment body (1+ lines)
 *   tag      optional "作者赞过" / "作者已置顶"
 *   time     "N{秒|分钟|小时|天|周|月}前·地区"  ← boundary
 *   blank
 *   N        like count (digits only)
 *   "分享" / "回复"
 *
 * Returns the joined body or null if structure doesn't match.
 */
export function extractCommentBody(innerText: string): string | null {
  const TIME_RE = /^\d+\s*(秒|分钟|小时|天|周|月)前(·|・|\s|$)/;
  const SKIP = new Set(["...", "…", "作者赞过", "作者已置顶"]);
  const lines = innerText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const timeIdx = lines.findIndex((l) => TIME_RE.test(l));
  if (timeIdx < 1) return null;
  const body = lines
    .slice(1, timeIdx)
    .filter((l) => !SKIP.has(l))
    .join(" ")
    .trim();
  return body || null;
}

/**
 * Resolve final metrics from raw page stats. Labeled values win; anything the
 * label pass missed falls back to the positional order of the action bar.
 *
 * Pure and DOM-free so the assignment logic can be unit-tested without a browser.
 */
export function resolveScrapedMetrics(raw: RawStats): {
  likes: number;
  comments: number;
  saves: number;
  shares: number;
} {
  const parse = (s?: string) => (s ? parseDouyinNumber(s) : 0);
  let likes = parse(raw.labeled.likes);
  let comments = parse(raw.labeled.comments);
  let saves = parse(raw.labeled.saves);
  let shares = parse(raw.labeled.shares);

  // Positional fallback for anything the label pass missed.
  const bar = raw.barNumbers.map(parseDouyinNumber).filter((n) => n > 0);
  if (!likes && bar[0]) likes = bar[0];
  if (!comments && bar[1]) comments = bar[1];
  if (!saves && bar[2]) saves = bar[2];
  if (!shares && bar[3]) shares = bar[3];

  return { likes, comments, saves, shares };
}

/**
 * Navigate to a Douyin video page and try to scrape the visible stats.
 */
async function scrapePage(
  page: {
    goto: (url: string, opts?: { waitUntil?: string; timeout?: number }) => Promise<void>;
    waitForTimeout: (ms: number) => Promise<void>;
    title: () => Promise<string>;
    $$: (selector: string) => Promise<Array<{ textContent: () => Promise<string | null> }>>;
    $: (selector: string) => Promise<{ textContent: () => Promise<string | null> } | null>;
    evaluate: <T>(fn: (...args: unknown[]) => T) => Promise<T>;
    close: () => Promise<void>;
  },
  url: string
): Promise<ScrapedDouyinData> {
  const result: ScrapedDouyinData = {
    likes: 0,
    comments: 0,
    topComments: [],
    partial: true
  };

  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
  } catch {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 });
    } catch (err) {
      result.error = `页面加载失败: ${String(err)}`;
      return result;
    }
  }

  await page.waitForTimeout(3_000);

  try {
    result.title = await page.title();
  } catch {
    // ignore
  }

  // 主指标是点赞数（公域可见）。抖音不公开播放量，所以这里按「标签 → 数字」抓
  // 点赞/收藏/评论/转发，而不是“取页面最大数字”。先按 aria-label / 邻近文字匹配，
  // 匹配不到再退回操作栏常见顺序（点赞 → 评论 → 收藏 → 转发）。
  let raw: RawStats = { labeled: {}, barNumbers: [] };
  try {
    raw = await page.evaluate(() => {
      const NUM = /[\d.]+\s*[万亿wW]?/;
      const NUM_ONLY = /^[\d.]+\s*[万亿wW]?$/;
      const pickNumberNear = (el: Element | null): string | undefined => {
        if (!el) return undefined;
        // self, then siblings, then parent text
        const candidates = [el.textContent, el.nextElementSibling?.textContent, el.previousElementSibling?.textContent, el.parentElement?.textContent];
        for (const t of candidates) {
          const m = t?.match(NUM);
          if (m) return m[0].trim();
        }
        return undefined;
      };

      const findByLabel = (keywords: string[]): string | undefined => {
        const all = Array.from(document.querySelectorAll("[aria-label],[title],[class]"));
        for (const el of all) {
          const meta = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`;
          if (keywords.some((k) => meta.includes(k))) {
            const n = pickNumberNear(el);
            if (n) return n;
          }
        }
        return undefined;
      };

      const labeled = {
        likes: findByLabel(["点赞", "赞"]),
        saves: findByLabel(["收藏"]),
        comments: findByLabel(["评论"]),
        shares: findByLabel(["分享", "转发"]),
      };

      // Positional fallback: numbers inside an action/interaction bar.
      // Collect per leaf element rather than running a regex over the whole
      // container's textContent — the container concatenates sibling counts
      // without separators (e.g. "128" + "1.4万" → "1281.4万"), which a regex
      // then mis-parses as ~12.8M. Each count lives in its own leaf node, so
      // taking one number per leaf keeps the sequence intact
      // (likes → comments → saves → shares).
      const bar = document.querySelector('[class*="action"],[class*="Action"],[class*="interact"],[class*="Interact"]');
      const barNumbers: string[] = [];
      if (bar) {
        for (const el of Array.from(bar.querySelectorAll("*"))) {
          if (el.children.length > 0) continue; // leaf nodes only
          const t = el.textContent?.trim();
          if (t && NUM_ONLY.test(t)) barNumbers.push(t);
        }
      }

      return { labeled, barNumbers };
    });
  } catch {
    // fall through to defaults
  }

  const { likes, comments, saves, shares } = resolveScrapedMetrics(raw);

  result.likes = likes;
  result.comments = comments;
  if (saves > 0) result.saves = saves;
  if (shares > 0) result.shares = shares;

  // Top comments. Douyin exposes a stable `data-e2e="comment-item"` hook —
  // each item's innerText follows a predictable shape (nickname → body →
  // "N天前·地区" → like count → 分享/回复). We read innerText in-page (DOM
  // line breaks are preserved) and parse it with extractCommentBody.
  // We also nudge the page to trigger lazy comment render before reading.
  try {
    await page.evaluate(() => {
      window.scrollBy(0, 1200);
    });
    await page.waitForTimeout(2_500);

    const rawComments = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('[data-e2e="comment-item"]'));
      return items.slice(0, 15).map((el) => (el as HTMLElement).innerText || "");
    });

    const bodies: string[] = [];
    for (const raw of rawComments) {
      const body = extractCommentBody(raw);
      if (body && body.length >= 2 && body.length <= 400) bodies.push(body);
    }
    result.topComments = [...new Set(bodies)].slice(0, 5);
  } catch {
    // no comments
  }

  result.partial = result.likes === 0;
  if (result.partial && !result.error) {
    result.error = "未能从页面提取到点赞数据，可能遇到反爬、需要登录或页面结构变化";
  }

  return result;
}

/**
 * Scrape a single Douyin video by URL.
 */
export async function scrapeDouyinVideo(url: string): Promise<ScrapedDouyinData> {
  const pw = await getPlaywright();
  const browser = await pw.chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      userAgent: DOUYIN_UA,
      viewport: { width: 1280, height: 800 },
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai"
    });
    const page = await context.newPage();

    try {
      return await scrapePage(page, url);
    } finally {
      await page.close();
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

/**
 * Convert scraped data into RetroMetrics format.
 */
export function toRetroMetrics(
  contentId: string,
  url: string,
  data: ScrapedDouyinData
): Omit<RetroMetrics, "contentId" | "capturedAt" | "followersGained" | "subjectiveNote"> {
  return {
    url,
    likes: data.likes,
    comments: data.comments,
    shares: data.shares,
    saves: data.saves,
    source: "auto_scrape",
    topComments: data.topComments
  };
}
