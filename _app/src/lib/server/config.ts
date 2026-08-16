import os from "node:os";
import path from "node:path";

/**
 * Where the local data lives (scripts / predictions / retros / state).
 *
 * Priority:
 *   1. CHEAT_ON_CONTENT_ROOT env var — set by the launcher / launchd service.
 *   2. Portable default in the user's home dir — works on any machine, no
 *      external volume required. This is what makes the package distributable.
 */
export const DEFAULT_PROJECT_ROOT =
  process.env.CHEAT_ON_CONTENT_ROOT || path.join(os.homedir(), "CheatOnContent");

export const DEFAULT_PROJECT_ID = "default";
export const WEB_STATE_FILE = ".coc-web-state.json";
export const OBSERVATION_STORE_FILE = ".coc-observations.json";

/**
 * Optional explicit path to a Playwright module, used by the auto-retro scraper.
 *
 * Resolution order (handled by the scraper itself):
 *   1. This env override (PLAYWRIGHT_MODULE_PATH) — absolute path to an installed `playwright` module.
 *   2. The project's own `playwright` dependency (standard node resolution).
 *
 * Returning undefined means "no override; resolve from project node_modules".
 */
export function getPlaywrightModulePath(): string | undefined {
  const override = process.env.PLAYWRIGHT_MODULE_PATH?.trim();
  return override ? override : undefined;
}

export type LLMConfig = {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  timeoutMs: number;
};

/**
 * Read LLM config from env vars (highest priority) then persisted file.
 * For API routes, inject persisted config to allow UI override of env defaults.
 */
export function getLLMConfig(persisted?: Partial<LLMConfig>): LLMConfig {
  // Env vars always take priority for security-sensitive fields
  const envEnabled = process.env.LLM_ENABLED;
  const envApiKey = process.env.LLM_API_KEY;

  return {
    enabled: envEnabled != null ? envEnabled === "true" : (persisted?.enabled ?? false),
    baseUrl: process.env.LLM_API_BASE_URL || persisted?.baseUrl || "https://api.openai.com/v1",
    apiKey: envApiKey || persisted?.apiKey || "",
    modelId: process.env.LLM_MODEL_ID || persisted?.modelId || "gpt-4o-mini",
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || persisted?.timeoutMs || 10000
  };
}
