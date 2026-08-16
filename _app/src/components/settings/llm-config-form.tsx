"use client";

import { useState, useEffect, useTransition } from "react";
import { CheckCircle2, Cpu, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";

type LLMConfigData = {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  timeoutMs: number;
};

const COMMON_PROVIDERS = [
  { label: "OpenAI (GPT-4o-mini)", value: "https://api.openai.com/v1", modelId: "gpt-4o-mini" },
  { label: "OpenAI (GPT-4o)", value: "https://api.openai.com/v1", modelId: "gpt-4o" },
  { label: "OpenAI (GPT-4.1-mini)", value: "https://api.openai.com/v1", modelId: "gpt-4.1-mini" },
  { label: "本地 Ollama", value: "http://localhost:11434/v1", modelId: "qwen2.5-7b-instruct" },
  { label: "DeepSeek (兼容)", value: "https://api.deepseek.com/v1", modelId: "deepseek-chat" },
  { label: "自定义", value: "", modelId: "" }
];

export function LlmConfigForm() {
  const toast = useToast();
  const [config, setConfig] = useState<LLMConfigData | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [providerKey, setProviderKey] = useState("custom");
  const [saving, startSaving] = useTransition();
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    fetch("/api/llm-config")
      .then((r) => r.json())
      .then((data) => {
        setConfig(data);
        setKeyInput(data.apiKey === "********" ? "" : data.apiKey || "");
        // Detect provider from baseUrl+modelId
        const match = COMMON_PROVIDERS.find(
          (p) => p.value === data.baseUrl && p.modelId === data.modelId
        );
        setProviderKey(match ? match.value + "|" + match.modelId : "custom");
      })
      .catch(() => toast.error("无法加载 AI 配置"));
    // Load once on mount only — must NOT re-run on toast/render changes,
    // otherwise a re-fetch resets keyInput and wipes what the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!config) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        正在加载配置...
      </div>
    );
  }

  function update(fields: Partial<LLMConfigData>) {
    setConfig((prev) => (prev ? { ...prev, ...fields } : prev));
  }

  function handleProviderChange(key: string) {
    setProviderKey(key);
    if (key === "custom") return;
    const [baseUrl, modelId] = key.split("|");
    update({ baseUrl, modelId });
  }

  function save() {
    startSaving(async () => {
      try {
        const payload = { ...config };
        // Only send apiKey if user typed a new one
        if (keyInput.trim()) {
          (payload as Record<string, unknown>).apiKey = keyInput.trim();
        } else {
          delete (payload as Record<string, unknown>).apiKey;
        }
        const res = await fetch("/api/llm-config", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error((await res.json()).error || "保存失败");
        const saved = await res.json();
        setConfig(saved);
        setKeyInput("");
        toast.success("AI 配置已保存");
      } catch (err) {
        toast.error(String(err));
      }
    });
  }

  async function test() {
    setTesting(true);
    try {
      const res = await fetch("/api/llm-config/test", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        toast.success(`连接成功！模型: ${data.modelId}`);
      } else {
        toast.error(data.error || "连接失败");
      }
    } catch {
      toast.error("测试请求失败");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Enable toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5" />
          <label className="text-sm font-medium">启用 AI 辅助</label>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          onClick={() => update({ enabled: !config.enabled })}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
            config.enabled ? "bg-tide" : "bg-slate-300"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
              config.enabled ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      {!config.enabled ? (
        <p className="text-sm text-slate-500">
          启用后，预测将包含话题热度、受众匹配、内容原创等 AI 分析。
          不启用时使用基础预测，效果也不错。
        </p>
      ) : (
        <div className="space-y-4">
          {/* Provider quick select */}
          <FormField label="服务商">
            <Select
              value={providerKey}
              onChange={(e) => handleProviderChange(e.target.value)}
            >
              {COMMON_PROVIDERS.map((p) => {
                const optValue =
                  p.value === "" && p.modelId === "" ? "custom" : p.value + "|" + p.modelId;
                return (
                  <option key={optValue} value={optValue}>
                    {p.label}
                  </option>
                );
              })}
            </Select>
          </FormField>

          {/* API Base URL */}
          <FormField label="API 地址" hint="OpenAI 兼容接口地址">
            <Input
              value={config.baseUrl}
              onChange={(e) => {
                update({ baseUrl: e.target.value });
                setProviderKey("custom");
              }}
              placeholder="https://api.openai.com/v1"
            />
          </FormField>

          {/* Model ID */}
          <FormField label="模型 ID">
            <Input
              value={config.modelId}
              onChange={(e) => {
                update({ modelId: e.target.value });
                setProviderKey("custom");
              }}
              placeholder="gpt-4o-mini"
            />
          </FormField>

          {/* API Key */}
          <FormField
            label="API Key"
            hint="仅保存在本地项目数据目录，不会上传到任何服务器"
          >
            <div className="flex gap-2">
              <Input
                type={showKey ? "text" : "password"}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="输入新的 API Key（留空则不修改）"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-300 text-slate-500 hover:bg-slate-50"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </FormField>

          {/* Buttons */}
          <div className="flex gap-3">
            <Button variant="primary" loading={saving} onClick={save}>
              <CheckCircle2 className="h-4 w-4" />
              保存配置
            </Button>
            <Button variant="secondary" loading={testing} onClick={test}>
              测试连接
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
