import { NextResponse } from "next/server";
import type { PostingTime } from "@/lib/domain/types";
import { getContent, saveContentPostingTime } from "@/lib/server/cheat-file-adapter";

const VALID_POSTING_TIMES = new Set<PostingTime>(["morning", "noon", "evening", "night"]);

export async function PATCH(
  request: Request,
  { params }: { params: { contentId: string } }
) {
  try {
    const body = (await request.json()) as { postingTime?: PostingTime | null };
    // Accept null/undefined as a clear signal; reject unknown values.
    if (body.postingTime != null && !VALID_POSTING_TIMES.has(body.postingTime)) {
      return NextResponse.json({ error: "无效的发布时段。" }, { status: 400 });
    }

    const content = await getContent(params.contentId);
    if (!content) {
      return NextResponse.json({ error: "没有找到这条内容。" }, { status: 404 });
    }

    await saveContentPostingTime(params.contentId, body.postingTime ?? undefined);
    return NextResponse.json({
      contentId: params.contentId,
      postingTime: body.postingTime ?? null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "保存失败。" },
      { status: 500 }
    );
  }
}
