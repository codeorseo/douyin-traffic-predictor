import { NextResponse } from "next/server";
import { listRules, promoteToRule } from "@/lib/server/cheat-file-adapter";
import type { ScoringRule } from "@/lib/domain/types";

export async function GET() {
  const rules = await listRules();
  return NextResponse.json({ rules });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    patternIds?: string[];
    name?: string;
    dimension?: ScoringRule["dimension"];
    weightAdjustment?: number;
    condition?: string;
  };
  if (
    !body.patternIds?.length ||
    !body.name ||
    !body.dimension ||
    body.weightAdjustment == null ||
    !body.condition
  ) {
    return NextResponse.json(
      { error: "缺少 patternIds、name、dimension、weightAdjustment 或 condition。" },
      { status: 400 }
    );
  }
  const rule = await promoteToRule(
    body.patternIds,
    body.name,
    body.dimension,
    body.weightAdjustment,
    body.condition
  );
  return NextResponse.json({ rule });
}
