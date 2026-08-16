import { getLLMConfig } from "../config";
import type { LLMConfig } from "../config";

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

/**
 * Call an OpenAI-compatible LLM API.
 * Returns the assistant's text response, or `null` on any error / timeout.
 *
 * Configuration priority: env vars > persisted config > defaults.
 * Set LLM_ENABLED=true (or enable in Settings UI) and provide a valid
 * LLM_API_KEY (or persist apiKey in Settings UI) to use.
 */
export async function callLLM(
  systemPrompt: string,
  userPrompt: string,
  persisted?: Partial<LLMConfig>
): Promise<{ text: string; modelId: string } | null> {
  const cfg = getLLMConfig(persisted);
  if (!cfg.enabled) return null;
  if (!cfg.apiKey && !cfg.baseUrl.includes("localhost") && !cfg.baseUrl.includes("127.0.0.1")) {
    return null;
  }

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];

  const url = `${cfg.baseUrl.replace(/\/+$/, "")}/chat/completions`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: cfg.modelId,
        messages,
        temperature: 0.3,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(`[LLM] API returned ${res.status}: ${res.statusText}`);
      return null;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.length === 0) {
      console.warn("[LLM] Empty response content");
      return null;
    }

    return { text: content, modelId: cfg.modelId };
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : "unknown";
    console.warn(`[LLM] Request failed: ${name}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Connection test for the Settings UI.
 *
 * Unlike callLLM, this does NOT force `response_format: json_object` — that mode
 * is rejected by DeepSeek/OpenAI when the prompt lacks the word "json", which made
 * the old test fail for valid keys. It also surfaces the real API error so the UI
 * can show why a connection failed instead of a generic message.
 */
export async function testLLMConnection(
  persisted?: Partial<LLMConfig>
): Promise<
  | { ok: true; modelId: string; text: string }
  | { ok: false; status?: number; error: string }
> {
  const cfg = getLLMConfig(persisted);
  const isLocal = cfg.baseUrl.includes("localhost") || cfg.baseUrl.includes("127.0.0.1");
  if (!cfg.enabled) return { ok: false, error: "LLM 未启用" };
  if (!cfg.apiKey && !isLocal) return { ok: false, error: "未配置 API Key" };

  const url = `${cfg.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: cfg.modelId,
        messages: [{ role: "user", content: "回复两个字：你好" }],
        temperature: 0,
        max_tokens: 16,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const raw = await res.text().catch(() => "");
      let detail = "";
      try {
        const j = JSON.parse(raw);
        detail = j?.error?.message || j?.message || "";
      } catch {
        detail = raw.slice(0, 200);
      }
      return { ok: false, status: res.status, error: detail || res.statusText || `HTTP ${res.status}` };
    }

    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content ?? "";
    return { ok: true, modelId: cfg.modelId, text };
  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : "unknown";
    const msg =
      name === "AbortError"
        ? `请求超时（${cfg.timeoutMs}ms），请检查 API 地址是否可达`
        : err instanceof Error
          ? err.message
          : "网络请求失败";
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}
