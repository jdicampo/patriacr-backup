import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export type MCPUsage = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

type MCPPrice = {
  inputPerMillion?: number;
  outputPerMillion?: number;
  perRequest?: number;
};

type MCPLogInput = {
  action: string;
  provider?: string;
  model?: string;
  articleId?: number;
  articleTitle?: string;
  status: "success" | "error";
  durationMs: number;
  usage?: MCPUsage;
  error?: unknown;
};

type MCPLogEntry = MCPLogInput & {
  timestamp: string;
  costUsd: number | null;
  costStatus: "calculated" | "not_configured" | "no_usage";
  error?: string;
};

const logPath = () =>
  process.env.MCP_LOG_PATH?.trim() ||
  path.join(process.cwd(), ".manus-logs", "mcp-requests.jsonl");

const finiteNumber = (value: unknown): number | undefined => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
};

const usageValue = (usage: MCPUsage | undefined, key: keyof MCPUsage) =>
  finiteNumber(usage?.[key]);

const configuredPrices = (): Record<string, MCPPrice> => {
  const raw = process.env.MCP_MODEL_PRICING_JSON?.trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, MCPPrice>;
  } catch {
    return {};
  }
};

const calculateCost = (
  provider: string | undefined,
  model: string | undefined,
  usage: MCPUsage | undefined
): Pick<MCPLogEntry, "costUsd" | "costStatus"> => {
  const inputTokens = usageValue(usage, "inputTokens") ?? 0;
  const outputTokens = usageValue(usage, "outputTokens") ?? 0;
  const hasUsage = inputTokens > 0 || outputTokens > 0;
  if (!hasUsage && !provider && !model) {
    return { costUsd: null, costStatus: "no_usage" };
  }

  const price = configuredPrices()[`${provider ?? "unknown"}:${model ?? "unknown"}`];
  if (!price) return { costUsd: null, costStatus: hasUsage ? "not_configured" : "no_usage" };

  const inputRate = finiteNumber(price.inputPerMillion) ?? 0;
  const outputRate = finiteNumber(price.outputPerMillion) ?? 0;
  const requestRate = finiteNumber(price.perRequest) ?? 0;
  const costUsd =
    (inputTokens / 1_000_000) * inputRate +
    (outputTokens / 1_000_000) * outputRate +
    requestRate;
  return { costUsd: Number(costUsd.toFixed(8)), costStatus: "calculated" };
};

const safeError = (error: unknown): string | undefined => {
  if (!error) return undefined;
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/(?:sk|key|token|api[_ -]?key)[=: ]+[A-Za-z0-9._-]+/gi, "$1=[redacted]").slice(0, 500);
};

export async function appendMCPRequestLog(input: MCPLogInput): Promise<MCPLogEntry> {
  const { error: rawError, ...logInput } = input;
  const usage = input.usage;
  const inputTokens = usageValue(usage, "inputTokens");
  const outputTokens = usageValue(usage, "outputTokens");
  const totalTokens = usageValue(usage, "totalTokens");
  const cost = calculateCost(input.provider, input.model, usage);
  const entry: MCPLogEntry = {
    ...logInput,
    timestamp: new Date().toISOString(),
    usage: usage
      ? {
          ...(inputTokens === undefined ? {} : { inputTokens }),
          ...(outputTokens === undefined ? {} : { outputTokens }),
          ...(totalTokens === undefined ? {} : { totalTokens }),
        }
      : undefined,
    ...cost,
    ...(rawError ? { error: safeError(rawError) } : {}),
  };
  const file = logPath();
  await mkdir(path.dirname(file), { recursive: true });
  await appendFile(file, `${JSON.stringify(entry)}\n`, { encoding: "utf8", mode: 0o600 });
  return entry;
}
