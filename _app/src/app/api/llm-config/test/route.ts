import { NextResponse } from "next/server";
import { readLLMConfig } from "@/lib/server/llm-config-store";
import { testLLMConnection } from "@/lib/server/llm/llm-client";

export async function POST() {
  const config = await readLLMConfig();

  if (!config.enabled) {
    return NextResponse.json({ error: "LLM 未启用。请先在设置页启用并保存。" }, { status: 400 });
  }

  if (!config.apiKey && !config.baseUrl.includes("localhost") && !config.baseUrl.includes("127.0.0.1")) {
    return NextResponse.json({ error: "未配置 API Key。本地 Ollama 无需 Key，云端服务需要提供。" }, { status: 400 });
  }

  const result = await testLLMConnection(config);

  if (!result.ok) {
    // Surface the real provider error (model not found, auth, timeout…) so the
    // user can fix it, instead of a generic "连接失败".
    const suffix = result.status ? `（HTTP ${result.status}）` : "";
    return NextResponse.json({ error: `连接失败：${result.error}${suffix}` }, { status: 502 });
  }

  return NextResponse.json({ modelId: result.modelId, response: result.text.slice(0, 200) });
}
