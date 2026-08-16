import { NextResponse } from "next/server";
import { listContents, buildRetroDraft, confirmRetro } from "@/lib/server/cheat-file-adapter";
import { scrapeDouyinVideo, toRetroMetrics } from "@/lib/server/auto-retro";

/**
 * POST /api/auto-retro
 * Body: { contentId?: string }
 *
 * Without contentId: runs auto-retro for ALL retro_due items.
 * With contentId: runs auto-retro for a single content item.
 *
 * Returns a summary of processed items.
 */
export async function POST(request: Request) {
  const contents = await listContents();

  let body: { contentId?: string } = {};
  try {
    body = await request.json();
  } catch {
    // no body, process all due
  }

  const targets = body.contentId
    ? contents.filter((c) => c.id === body.contentId)
    : contents.filter((c) => c.status === "retro_due");

  if (targets.length === 0) {
    const msg = body.contentId
      ? `未找到内容 ${body.contentId} 或该内容不在待复盘状态。`
      : "没有待自动复盘的内容（所有 retro_due 项为空）。";
    return NextResponse.json({ message: msg, results: [] });
  }

  const results: Array<{
    contentId: string;
    title: string;
    success: boolean;
    error?: string;
    likes?: number;
    saves?: number;
    comments?: number;
  }> = [];

  for (const content of targets) {
    if (!content.publishUrl) {
      results.push({
        contentId: content.id,
        title: content.title,
        success: false,
        error: "未登记发布链接"
      });
      continue;
    }

    try {
      // Scrape Douyin data
      const scraped = await scrapeDouyinVideo(content.publishUrl);

      if (scraped.error && scraped.partial) {
        // Try partial: at least we need the like count (primary metric)
        if (scraped.likes === 0) {
          results.push({
            contentId: content.id,
            title: content.title,
            success: false,
            error: scraped.error
          });
          continue;
        }
      }

      // Build retro draft
      const metrics = toRetroMetrics(content.id, content.publishUrl, scraped);
      const retro = buildRetroDraft(
        { ...content, predictedBucket: content.predictedBucket, predictedCenter: content.predictedCenter },
        metrics
      );

      // Write retro file
      await confirmRetro(retro);

      results.push({
        contentId: content.id,
        title: content.title,
        success: true,
        likes: scraped.likes,
        saves: scraped.saves,
        comments: scraped.comments
      });
    } catch (err) {
      results.push({
        contentId: content.id,
        title: content.title,
        success: false,
        error: String(err)
      });
    }
  }

  const succeeded = results.filter((r) => r.success).length;
  const failed = results.filter((r) => !r.success).length;

  return NextResponse.json({
    message: `批量复盘完成：成功 ${succeeded} 条，失败 ${failed} 条。`,
    results
  });
}
