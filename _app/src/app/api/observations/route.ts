import { NextResponse } from "next/server";
import {
  getObservationStore,
  listObservations,
  updateObservationStatus
} from "@/lib/server/cheat-file-adapter";
import type { ObservationStatus } from "@/lib/domain/types";

export async function GET() {
  const [observations, store] = await Promise.all([
    listObservations(),
    getObservationStore()
  ]);
  return NextResponse.json({ observations, store });
}

export async function PATCH(request: Request) {
  const body = (await request.json()) as {
    observationId?: string;
    status?: ObservationStatus;
  };
  if (!body.observationId || !body.status) {
    return NextResponse.json(
      { error: "缺少 observationId 或 status。" },
      { status: 400 }
    );
  }
  if (!["candidate", "accepted", "rejected"].includes(body.status)) {
    return NextResponse.json({ error: "无效的状态值。" }, { status: 400 });
  }
  const store = await updateObservationStatus(body.observationId, body.status);
  return NextResponse.json({ store });
}
