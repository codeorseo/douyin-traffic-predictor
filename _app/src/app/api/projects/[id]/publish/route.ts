import { NextResponse } from "next/server";
import { buildPublishRegistration, registerPublish } from "@/lib/server/cheat-file-adapter";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    contentId?: string;
    url?: string;
    publishedAt?: string;
  };
  if (!body.contentId) {
    return NextResponse.json({ error: "缺少内容 ID。" }, { status: 400 });
  }
  if (!body.url?.startsWith("http")) {
    return NextResponse.json({ error: "请粘贴以 http 开头的抖音链接。" }, { status: 400 });
  }
  const input = buildPublishRegistration(
    body.contentId,
    body.url,
    body.publishedAt || new Date().toISOString()
  );
  const result = await registerPublish(input);
  return NextResponse.json({ publish: result });
}
