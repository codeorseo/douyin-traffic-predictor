import { NextResponse } from "next/server";
import type { RetroDraft } from "@/lib/domain/types";
import { confirmRetro, listContents } from "@/lib/server/cheat-file-adapter";
import { computeRetroFeedback } from "@/lib/server/retro-feedback";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { draft?: RetroDraft };
    if (!body.draft) return NextResponse.json({ error: "没有可确认的复盘草稿。" }, { status: 400 });
    const result = await confirmRetro(body.draft);

    // Compute feedback from all contents after retro is written
    let feedback = null;
    try {
      const contents = await listContents();
      feedback = computeRetroFeedback(contents, body.draft.contentId);
    } catch {
      // Feedback is supplementary — don't block retro confirmation on analysis errors
    }

    return NextResponse.json({ ...result, feedback });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "复盘写入失败，请检查本地文件权限。" },
      { status: 500 }
    );
  }
}
