import { NextResponse } from "next/server";
import { toggleRuleActive } from "@/lib/server/cheat-file-adapter";

export async function PATCH(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const rule = await toggleRuleActive(params.id);
  if (!rule) {
    return NextResponse.json({ error: "规则不存在。" }, { status: 404 });
  }
  return NextResponse.json({ rule });
}
