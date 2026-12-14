export const MCP_MODEL_OPTIONS = [
  { provider: "openai", model: "gpt-5.4-mini", cost: "bajo", label: "OpenAI · GPT-5.4 mini" },
  { provider: "openai", model: "gpt-5.4", cost: "medio", label: "OpenAI · GPT-5.4" },
  { provider: "openai", model: "gpt-5.5", cost: "alto", label: "OpenAI · GPT-5.5" },
  { provider: "anthropic", model: "claude-haiku-5-5", cost: "bajo", label: "Claude · Haiku 5.5" },
  { provider: "anthropic", model: "claude-sonnet-5-5", cost: "medio", label: "Claude · Sonnet 5.5" },
  { provider: "anthropic", model: "claude-opus-5-5", cost: "alto", label: "Claude · Opus 5.5" },
  { provider: "deepseek", model: "deepseek-flash", cost: "bajo", label: "DeepSeek · Flash" },
  { provider: "deepseek", model: "deepseek-v4-pro", cost: "alto", label: "DeepSeek · V4 Pro" },
] as const;

export type MCPProvider = (typeof MCP_MODEL_OPTIONS)[number]["provider"];
export type MCPCost = (typeof MCP_MODEL_OPTIONS)[number]["cost"];
