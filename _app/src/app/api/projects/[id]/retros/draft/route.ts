import { NextResponse } from "next/server";
import { buildRetroDraft, getContent } from "@/lib/server/cheat-file-adapter";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    contentId?: string;
    url?: string;
    views?: number;
    likes?: number;
    comments?: number;
    shares?: number;
    saves?: number;
    followersGained?: number;
    topComments?: string[];
    subjectiveNote?: string;
  };
  if (!body.contentId) return NextResponse.json({ error: "缺少内容 ID。" }, { status: 400 });
  if (!body.url?.startsWith("http")) {
    return NextResponse.json({ error: "请填写以 http 开头的发布链接。" }, { status: 400 });
  }
  if (!Number.isFinite(body.likes) || !Number.isFinite(body.comments)) {
    return NextResponse.json({ error: "点赞数、评论数都必须填写数字。" }, { status: 400 });
  }
  const topComments = (body.topComments || []).map((item) => item.trim()).filter(Boolean);
  if (topComments.length < 3) {
    return NextResponse.json({ error: "代表性评论至少需要 3 条，每条一行。" }, { status: 400 });
  }
  const content = await getContent(body.contentId);
  if (!content) return NextResponse.json({ error: "没有找到这条内容。" }, { status: 404 });

  const likes = Number(body.likes);
  const comments = Number(body.comments);
  const saves = body.saves != null ? Number(body.saves) : undefined;

  const draft = buildRetroDraft(content, {
    url: body.url,
    likes,
    comments,
    views: body.views == null ? undefined : Number(body.views),
    shares: body.shares == null ? undefined : Number(body.shares),
    saves,
    followersGained: body.followersGained == null ? undefined : Number(body.followersGained),
    topComments,
    subjectiveNote: body.subjectiveNote
  });

  return NextResponse.json({ draft });
}
