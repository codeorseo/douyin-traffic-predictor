import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import type { ConfirmedPrediction, PredictionDraft } from "@/lib/domain/types";
import { confirmPrediction } from "@/lib/server/cheat-file-adapter";
import { DEFAULT_PROJECT_ROOT } from "@/lib/server/config";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      draft?: PredictionDraft;
      confirmation?: string;
      mode?: "new" | "append_version";
      baseContentId?: string;
    };
    if (body.confirmation !== "CONFIRM" && body.confirmation !== "确认") {
      return NextResponse.json({ error: "请输入「确认」后再锁定预测。" }, { status: 400 });
    }
    if (!body.draft) {
      return NextResponse.json({ error: "没有可锁定的预测草稿。" }, { status: 400 });
    }
    const mode = body.mode || "new";
    const baseContentId = mode === "append_version" ? (body.baseContentId || body.draft?.contentId) : undefined;
    const confirmed: ConfirmedPrediction = {
      ...body.draft,
      immutableConfirmed: true,
      confirmedAt: new Date().toISOString(),
      version: 1,
      predictionPath: ""
    };
    const result = await confirmPrediction(confirmed, undefined, mode, baseContentId);

    // Write prediction data as JSON
    const rootPath = DEFAULT_PROJECT_ROOT;
    const contentId = result.contentId;
    const version = result.version || 1;
    const versionSuffix = version > 1 ? `.v${version}` : "";
    const dataDir = path.join(rootPath, "prediction-data");
    await fs.mkdir(dataDir, { recursive: true });

    const jsonFileName = `${contentId}${versionSuffix}.json`;
    const jsonFilePath = path.join(dataDir, jsonFileName);
    await fs.writeFile(jsonFilePath, JSON.stringify(confirmed, null, 2), "utf8");

    return NextResponse.json({
      ...result,
      predictionJsonPath: jsonFilePath
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "确认锁定失败，请检查本地文件权限。" },
      { status: 500 }
    );
  }
}
