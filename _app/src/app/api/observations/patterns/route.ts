import { NextResponse } from "next/server";
import { listPatterns, promoteToPattern } from "@/lib/server/cheat-file-adapter";
import type { ObservationPattern } from "@/lib/domain/types";

export async function GET() {
  const patterns = await listPatterns();
  return NextResponse.json({ patterns });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    observationIds?: string[];
    title?: string;
    description?: string;
    direction?: ObservationPattern["direction"];
  };
  if (!body.observationIds?.length || !body.title || !body.description || !body.direction) {
    return NextResponse.json(
      { error: "缺少 observationIds、title、description 或 direction。" },
      { status: 400 }
    );
  }
  const pattern = await promoteToPattern(
    body.observationIds,
    body.title,
    body.description,
    body.direction
  );
  return NextResponse.json({ pattern });
}
