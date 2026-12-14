/**
 * MCPConnexions
 *
 * Servidor MCP por stdio, sin dependencias adicionales.
 * Expone las mismas herramientas para OpenAI, Claude y DeepSeek:
 * - improve_note: mejora título, descripción y cuerpo sin inventar hechos.
 * - create_social_post: crea un post breve para redes.
 * - generate_image: genera una imagen cuando el proveedor lo soporta.
 *
 * Ejecutar con: pnpm mcp
 * Configurar las claves solo en el entorno del servidor:
 * OPENAI_API_KEY, ANTHROPIC_API_KEY, DEEPSEEK_API_KEY
 */

import readline from "node:readline";
import { type MCPProvider } from "../shared/mcpModels";
import { appendMCPRequestLog, type MCPUsage } from "./mcpRequestLog";

type Json = Record<string, unknown>;

type NoteInput = {
  title: string;
  description: string;
  body: string;
  source?: string;
};

type ProviderResponse = {
  text: string;
  raw?: unknown;
  usage?: MCPUsage;
};

const DEFAULT_MODELS: Record<MCPProvider, string> = {
  openai: process.env.MCP_OPENAI_MODEL ?? "gpt-5.4-mini",
  anthropic: process.env.MCP_ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
  deepseek: process.env.MCP_DEEPSEEK_MODEL ?? "deepseek-flash",
};

const DEFAULT_IMAGE_MODEL =
  process.env.MCP_OPENAI_IMAGE_MODEL ?? "gpt-image-2";

const PROVIDER_LABELS: Record<MCPProvider, string> = {
  openai: "OpenAI",
  anthropic: "Claude (Anthropic)",
  deepseek: "DeepSeek",
};

const textContent = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .map(item => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "text" in item) {
          return String((item as { text?: unknown }).text ?? "");
        }
        return "";
      })
      .join("\n")
      .trim();
  }
  return "";
};

const envKey = (provider: MCPProvider): string => {
  const keys: Record<MCPProvider, string> = {
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    deepseek: "DEEPSEEK_API_KEY",
  };
  return keys[provider];
};

const apiKey = (provider: MCPProvider): string => {
  const key = process.env[envKey(provider)]?.trim();
  if (!key) {
    throw new Error(
      `Falta ${envKey(provider)}. Configure la clave del proveedor en el entorno del servidor.`
    );
  }
  return key;
};

const postJson = async (
  url: string,
  headers: Record<string, string>,
  body: Json
): Promise<Json> => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const payload = (await response.json().catch(() => ({}))) as Json;
  if (!response.ok) {
    const error = payload.error;
    const message =
      error && typeof error === "object" && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : JSON.stringify(payload);
    throw new Error(`${response.status}: ${message}`);
  }
  return payload;
};

const usageFromPayload = (provider: MCPProvider, payload: Json): MCPUsage | undefined => {
  const usage = payload.usage;
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) return undefined;
  const value = usage as Record<string, unknown>;
  const inputTokens = Number(value.input_tokens ?? value.prompt_tokens);
  const outputTokens = Number(value.output_tokens ?? value.completion_tokens);
  const totalTokens = Number(value.total_tokens);
  const normalized: MCPUsage = {
    ...(Number.isFinite(inputTokens) ? { inputTokens } : {}),
    ...(Number.isFinite(outputTokens) ? { outputTokens } : {}),
    ...(Number.isFinite(totalTokens) ? { totalTokens } : {}),
  };
  return Object.keys(normalized).length > 0 ? normalized : undefined;
};

const providerText = async (
  provider: MCPProvider,
  model: string,
  system: string,
  user: string
): Promise<ProviderResponse> => {
  const key = apiKey(provider);

  if (provider === "anthropic") {
    const anthropicBase = (process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com").replace(/\/$/, "");
    const payload = await postJson(
      `${anthropicBase}/v1/messages`,
      {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      {
        model,
        max_tokens: 8192,
        system,
        messages: [{ role: "user", content: user }],
      }
    );
    const text = textContent(payload.content);
    return { text, raw: payload, usage: usageFromPayload(provider, payload) };
  }

  const baseUrl =
    provider === "deepseek"
      ? process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com"
      : process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  const payload = await postJson(
    `${baseUrl.replace(/\/$/, "")}/chat/completions`,
    { Authorization: `Bearer ${key}` },
    {
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.2,
      max_tokens: 8192,
    }
  );
  const choice = Array.isArray(payload.choices) ? payload.choices[0] : undefined;
  const message = choice && typeof choice === "object" && "message" in choice
    ? (choice as { message?: { content?: unknown } }).message
    : undefined;
  return { text: textContent(message?.content), raw: payload, usage: usageFromPayload(provider, payload) };
};

const noteFromArgs = (args: Json): NoteInput => {
  const note = args.note && typeof args.note === "object" ? args.note : args;
  const value = note as Record<string, unknown>;
  const title = String(value.title ?? "").trim();
  const description = String(value.description ?? "").trim();
  const body = String(value.body ?? "").trim();
  if (!title && !description && !body) {
    throw new Error("Debe enviar al menos título, descripción o cuerpo de la nota.");
  }
  return {
    title,
    description,
    body,
    source: value.source ? String(value.source) : undefined,
  };
};

const editorialSystem = [
  "Eres editor de noticias de PatriaCR.",
  "Trabaja con los hechos de la nota y verifica en línea la fuente entregada cuando tengas acceso a ella.",
  "No inventes nombres, cifras, fechas, lugares, citas, causas ni consecuencias.",
  "Escribe en español claro para Costa Rica.",
  "Conserva la información verificable y no agregues enlaces dentro del texto.",
  "Usa *texto* para énfasis breve y ## al inicio de una línea para subtítulos.",
].join(" ");

const improveNote = async (args: Json): Promise<Json> => {
  const provider = String(args.provider ?? "openai") as MCPProvider;
  const model = String(args.model ?? DEFAULT_MODELS[provider]);
  if (!(provider in DEFAULT_MODELS)) throw new Error("Proveedor no válido.");
  const note = noteFromArgs(args);
  const result = await providerText(
    provider,
    model,
    editorialSystem,
    [
      "Devuelve únicamente JSON válido con estas claves: title, description, body, socialPost, verificationStatus, verificationNote.",
      "Reescribe de forma perceptible el título, la descripción y el cuerpo: corrige sintaxis, claridad, orden, repeticiones y tono periodístico humano.",
      `No devuelvas la nota idéntica ni te limites a corregir una palabra. El cuerpo original tiene ${note.body.length} caracteres; devuelve como mínimo aproximadamente el 85% de esa extensión (${Math.floor(note.body.length * 0.85)} caracteres), salvo que una fuente verificable obligue a corregir una afirmación. No la conviertas en un resumen ni elimines información verificable.`,
      "Conserva o amplía el nivel de detalle. Desarrolla los antecedentes, las explicaciones y las consecuencias que estén respaldados por fuentes, con varios párrafos completos y subtítulos cuando ayuden a la comprensión.",
      "Verifica en línea los hechos, nombres, cifras, fechas, citas y atribuciones usando la fuente entregada y fuentes públicas confiables. Si no puedes abrir o comprobar una fuente, indícalo en verificationStatus y verificationNote; no presentes el dato como confirmado.",
      "Puedes agregar contexto adicional que haga la nota más profesional y útil para el lector —por ejemplo, antecedentes, explicaciones o datos relacionados— únicamente si está confirmado por fuentes públicas confiables y es directamente relevante. No agregues contexto por suposición, conocimiento general no comprobado o memoria del modelo.",
      "No mantengas ni agregues una afirmación que contradiga una fuente verificable. Ante discrepancias, conserva la atribución, explica la diferencia en verificationNote y no elijas un dato arbitrariamente.",
      "Redacta en español claro. No dejes párrafos completos en inglés; conserva en inglés solo nombres propios o términos técnicos que normalmente se usan así.",
      "Si no hay fuente para cotejar, usa verificationStatus=fuente_no_disponible.",
      `NOTA:\n${JSON.stringify(note)}`,
    ].join("\n\n")
  );
  return { provider, model, result: result.text, usage: result.usage };
};

const createSocialPost = async (args: Json): Promise<Json> => {
  const provider = String(args.provider ?? "openai") as MCPProvider;
  const model = String(args.model ?? DEFAULT_MODELS[provider]);
  if (!(provider in DEFAULT_MODELS)) throw new Error("Proveedor no válido.");
  const note = noteFromArgs(args);
  const result = await providerText(
    provider,
    model,
    editorialSystem,
    [
      "Crea un post breve y atractivo para Facebook e Instagram.",
      "No inventes datos. Incluye al final exactamente: Ver la nota en el siguiente link:",
      "No incluyas un enlace después de esa frase; el sistema lo agregará.",
      `NOTA:\n${JSON.stringify(note)}`,
    ].join("\n\n")
  );
  return { provider, model, socialPost: result.text, usage: result.usage };
};

const generateImage = async (args: Json): Promise<Json> => {
  const provider = String(args.provider ?? "openai") as MCPProvider;
  const model = DEFAULT_IMAGE_MODEL;
  if (!(provider in DEFAULT_MODELS)) throw new Error("Proveedor no válido.");
  if (provider !== "openai") {
    throw new Error(
      `${PROVIDER_LABELS[provider]} no ofrece generación de imágenes mediante esta conexión MCP. Use provider=openai.`
    );
  }
  const prompt = String(args.prompt ?? "").trim();
  if (!prompt) throw new Error("Debe enviar prompt para la imagen.");
  const payload = await postJson(
    `${(process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "")}/images/generations`,
    { Authorization: `Bearer ${apiKey("openai")}` },
    {
      model,
      prompt,
      n: 1,
      size: String(args.size ?? "1536x1024"),
      // PatriaCR usa calidad media para mantener controlado el costo de imágenes.
      quality: "medium",
      output_format: "jpeg",
    }
  );
  return { provider, model, image: payload.data ?? [], usage: usageFromPayload(provider, payload) };
};

const writeMCPRequestLog = async (input: Parameters<typeof appendMCPRequestLog>[0]) => {
  try {
    const entry = await appendMCPRequestLog(input);
    console.info(
      `[MCP audit] ${JSON.stringify({
        action: entry.action,
        provider: entry.provider,
        model: entry.model,
        articleId: entry.articleId,
        status: entry.status,
        costUsd: entry.costUsd,
        costStatus: entry.costStatus,
        durationMs: entry.durationMs,
        error: entry.error,
      })}`
    );
  } catch (loggingError) {
    const message = loggingError instanceof Error ? loggingError.message : String(loggingError);
    console.error(`[MCP audit] No se pudo escribir el log: ${message.slice(0, 300)}`);
  }
};

const toolDefinitions = [
  {
    name: "improve_note",
    description: "Mejora título, descripción y cuerpo sin inventar información.",
    inputSchema: {
      type: "object",
      properties: {
        provider: { type: "string", enum: ["openai", "anthropic", "deepseek"] },
        model: { type: "string", description: "Modelo exacto del proveedor." },
        note: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            body: { type: "string" },
            source: { type: "string" },
          },
          additionalProperties: false,
        },
      },
      required: ["note"],
      additionalProperties: false,
    },
  },
  {
    name: "create_social_post",
    description: "Crea un post de redes sociales basado únicamente en la nota.",
    inputSchema: {
      type: "object",
      properties: {
        provider: { type: "string", enum: ["openai", "anthropic", "deepseek"] },
        model: { type: "string" },
        note: { type: "object" },
      },
      required: ["note"],
      additionalProperties: false,
    },
  },
  {
    name: "generate_image",
    description: "Solicita una imagen editorial; actualmente requiere provider=openai.",
    inputSchema: {
      type: "object",
      properties: {
        provider: {
          type: "string",
          enum: ["openai", "anthropic", "deepseek"],
          description: "Para imágenes debe ser openai; los otros proveedores no generan imágenes.",
        },
        model: { type: "string", description: "Se usa el modelo de imagen configurado, por defecto gpt-image-2." },
        prompt: { type: "string" },
        size: { type: "string", enum: ["1024x1024", "1536x1024", "1024x1536"] },
        quality: { type: "string", enum: ["medium"] },
      },
      required: ["prompt"],
      additionalProperties: false,
    },
  },
];

export async function callMCPTool(
  name: "improve_note" | "create_social_post" | "generate_image",
  args: Json
): Promise<Json> {
  const startedAt = Date.now();
  const provider = String(args.provider ?? "openai");
  const model = String(args.model ?? DEFAULT_MODELS[provider as MCPProvider] ?? "");
  const note = args.note && typeof args.note === "object" ? args.note as Record<string, unknown> : args;
  const article = args.articleId ? Number(args.articleId) : undefined;
  const articleTitle = typeof note.title === "string" ? note.title : undefined;
  try {
    const value = name === "improve_note"
      ? await improveNote(args)
      : name === "create_social_post"
        ? await createSocialPost(args)
        : await generateImage(args);
    await writeMCPRequestLog({
      action: name,
      provider,
      model,
      articleId: Number.isInteger(article) ? article : undefined,
      articleTitle,
      status: "success",
      durationMs: Date.now() - startedAt,
      usage: value.usage as MCPUsage | undefined,
    });
    return value;
  } catch (error) {
    await writeMCPRequestLog({
      action: name,
      provider,
      model,
      articleId: Number.isInteger(article) ? article : undefined,
      articleTitle,
      status: "error",
      durationMs: Date.now() - startedAt,
      error,
    });
    throw error;
  }
}

const result = (value: unknown) => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
});

const errorResult = (error: unknown) => ({
  isError: true,
  content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }],
});

export async function handleMCPMessage(message: Json): Promise<Json | null> {
  const id = message.id;
  const method = String(message.method ?? "");
  const params = (message.params ?? {}) as Json;

  if (method === "notifications/initialized" || method === "notifications/cancelled") return null;
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "MCPConnexions", version: "1.0.0" },
      },
    };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: toolDefinitions } };
  }
  if (method === "tools/call") {
    const name = String(params.name ?? "");
    const args = (params.arguments ?? {}) as Json;
    try {
      if (
        name !== "improve_note" &&
        name !== "create_social_post" &&
        name !== "generate_image"
      ) {
        throw new Error(`Herramienta MCP desconocida: ${name}`);
      }
      const value = await callMCPTool(name, args);
      return { jsonrpc: "2.0", id, result: result(value) };
    } catch (error) {
      return { jsonrpc: "2.0", id, result: errorResult(error) };
    }
  }
  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Método MCP desconocido: ${method}` },
  };
}

export async function startMCPConnexions(): Promise<void> {
  const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of input) {
    if (!line.trim()) continue;
    let message: Json;
    try {
      message = JSON.parse(line) as Json;
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } })}\n`);
      continue;
    }
    const response = await handleMCPMessage(message);
    if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
  }
}

if (process.argv[1]?.endsWith("MCPConnexions.ts")) {
  startMCPConnexions().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
