import fs from "node:fs/promises";
import path from "node:path";
import { DEFAULT_PROJECT_ROOT } from "./config";
import type { LLMConfig } from "./config";

const CONFIG_FILE = ".coc-llm-config.json";

function configPath(rootPath = DEFAULT_PROJECT_ROOT) {
  return path.join(rootPath, CONFIG_FILE);
}

const DEFAULT_LLM_CONFIG: LLMConfig = {
  enabled: false,
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  modelId: "gpt-4o-mini",
  timeoutMs: 10000
};

export async function readLLMConfig(rootPath = DEFAULT_PROJECT_ROOT): Promise<LLMConfig> {
  try {
    const raw = await fs.readFile(configPath(rootPath), "utf8");
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_LLM_CONFIG.enabled,
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : DEFAULT_LLM_CONFIG.baseUrl,
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : DEFAULT_LLM_CONFIG.apiKey,
      modelId: typeof parsed.modelId === "string" ? parsed.modelId : DEFAULT_LLM_CONFIG.modelId,
      timeoutMs: typeof parsed.timeoutMs === "number" ? parsed.timeoutMs : DEFAULT_LLM_CONFIG.timeoutMs
    };
  } catch {
    return { ...DEFAULT_LLM_CONFIG };
  }
}

export async function writeLLMConfig(
  config: Partial<LLMConfig>,
  rootPath = DEFAULT_PROJECT_ROOT
): Promise<LLMConfig> {
  const existing = await readLLMConfig(rootPath);
  const merged: LLMConfig = {
    enabled: config.enabled ?? existing.enabled,
    baseUrl: config.baseUrl ?? existing.baseUrl,
    apiKey: config.apiKey ?? existing.apiKey,
    modelId: config.modelId ?? existing.modelId,
    timeoutMs: config.timeoutMs ?? existing.timeoutMs
  };
  const filePath = configPath(rootPath);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await fs.writeFile(tmp, JSON.stringify(merged, null, 2) + "\n", "utf8");
  await fs.rename(tmp, filePath);
  return merged;
}
