import { NextResponse } from "next/server";
import { readLLMConfig, writeLLMConfig } from "@/lib/server/llm-config-store";

export async function GET() {
  const config = await readLLMConfig();
  // Mask apiKey for security in GET responses
  return NextResponse.json({
    ...config,
    apiKey: config.apiKey ? "********" : ""
  });
}

export async function PATCH(request: Request) {
  const body = (await request.json()) as {
    enabled?: boolean;
    baseUrl?: string;
    apiKey?: string;
    modelId?: string;
    timeoutMs?: number;
  };

  // Only update apiKey if a non-masked value is provided
  const update: Record<string, unknown> = {};
  if (typeof body.enabled === "boolean") update.enabled = body.enabled;
  if (typeof body.baseUrl === "string" && body.baseUrl.trim()) update.baseUrl = body.baseUrl.trim();
  if (typeof body.apiKey === "string" && body.apiKey !== "********" && body.apiKey.trim()) {
    update.apiKey = body.apiKey.trim();
  }
  if (typeof body.modelId === "string" && body.modelId.trim()) update.modelId = body.modelId.trim();
  if (typeof body.timeoutMs === "number" && body.timeoutMs > 0) update.timeoutMs = body.timeoutMs;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "没有可更新的字段。" }, { status: 400 });
  }

  const config = await writeLLMConfig(update);

  // Mask apiKey in response
  return NextResponse.json({
    ...config,
    apiKey: config.apiKey ? "********" : ""
  });
}
