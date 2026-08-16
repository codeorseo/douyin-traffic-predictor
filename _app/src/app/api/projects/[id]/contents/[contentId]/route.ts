import { NextResponse } from "next/server";
import { deleteContent, getContent } from "@/lib/server/cheat-file-adapter";

export async function DELETE(
  _request: Request,
  { params }: { params: { contentId: string } }
) {
  try {
    const content = await getContent(params.contentId);
    if (!content) {
      return NextResponse.json({ error: "没有找到这条内容。" }, { status: 404 });
    }

    const result = await deleteContent(params.contentId);
    return NextResponse.json({ contentId: params.contentId, deleted: result.deleted });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "删除失败。" },
      { status: 500 }
    );
  }
}
