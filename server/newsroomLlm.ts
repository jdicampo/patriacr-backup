import {
  invokeLLM,
  type InvokeParams,
  type InvokeResult,
  type MessageContent,
  type ResponseFormat,
} from "./_core/llm";
import { OPENAI_TEXT_MODEL } from "./openaiEditorial";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

type OpenAiResponse = {
  id?: string;
  created_at?: number;
  model?: string;
  status?: string;
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
  error?: { message?: string; code?: string; type?: string };
};

/**
 * The model catalog remains available while generation requests from the built-in
 * provider can be rejected with 412. This is not a rate-limit response and is
 * unrelated to the newsroom payload itself, so retrying the same provider only
 * wastes the two-minute Heartbeat window. Keep this classifier intentionally
 * narrow: ordinary upstream failures must still surface for investigation.
 */
export const isBuiltInGenerationUnavailable = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return (
    /LLM invoke failed:\s*412\b/i.test(message) &&
    /usage exhausted/i.test(message)
  );
};

const textPart = (part: MessageContent): string => {
  if (typeof part === "string") return part;
  if (part.type === "text") return part.text;
  throw new Error("El respaldo editorial solo admite mensajes de texto.");
};

const textFromMessage = (content: MessageContent | MessageContent[]): string =>
  (Array.isArray(content) ? content : [content]).map(textPart).join("\n");

const responseFormatForOpenAi = (
  format: ResponseFormat | undefined
): Record<string, unknown> | undefined => {
  if (!format || format.type === "text") return undefined;
  if (format.type === "json_object") {
    return { format: { type: "json_object" } };
  }
  return {
    format: {
      type: "json_schema",
      name: format.json_schema.name,
      strict: format.json_schema.strict ?? true,
      schema: format.json_schema.schema,
    },
  };
};

const responseText = (response: OpenAiResponse): string => {
  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text.trim();
  }
  return (response.output ?? [])
    .flatMap(item => item.content ?? [])
    .filter(part => part.type === "output_text")
    .map(part => part.text ?? "")
    .join("\n")
    .trim();
};

const invokeOpenAiFallback = async (
  params: InvokeParams
): Promise<InvokeResult> => {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "El respaldo editorial no puede ejecutarse porque falta la clave de OpenAI."
    );
  }

  const responseFormat = params.responseFormat ?? params.response_format;
  const response = await fetch(OPENAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({
      model: params.model ?? OPENAI_TEXT_MODEL,
      store: false,
      input: params.messages.map(message => ({
        // The Responses API uses developer instructions in place of a system
        // prompt, preserving the existing newsroom instruction hierarchy.
        role: message.role === "system" ? "developer" : message.role,
        content: textFromMessage(message.content),
      })),
      ...(responseFormatForOpenAi(responseFormat)
        ? { text: responseFormatForOpenAi(responseFormat) }
        : {}),
      ...(typeof (params.max_tokens ?? params.maxTokens) === "number"
        ? { max_output_tokens: params.max_tokens ?? params.maxTokens }
        : {}),
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as OpenAiResponse;
  if (!response.ok) {
    throw new Error(
      payload.error?.message ||
        `OpenAI respondió con estado ${response.status} en el respaldo editorial.`
    );
  }
  if (payload.status === "incomplete") {
    throw new Error("OpenAI no terminó la respuesta editorial automática.");
  }

  const content = responseText(payload);
  if (!content) {
    throw new Error("OpenAI no devolvió texto para la newsroom.");
  }

  return {
    id: payload.id ?? `openai-fallback-${Date.now()}`,
    created: payload.created_at ?? Math.floor(Date.now() / 1000),
    model: payload.model ?? params.model ?? OPENAI_TEXT_MODEL,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
  };
};

/**
 * Keeps the built-in provider as the first path. Only its confirmed 412
 * availability rejection switches the newsroom to the already-configured OpenAI
 * editorial integration. This avoids masking unrelated errors or changing the
 * behavior of manual editor actions.
 */
export async function invokeNewsroomLLM(
  params: InvokeParams
): Promise<InvokeResult> {
  try {
    return await invokeLLM(params);
  } catch (error) {
    if (!isBuiltInGenerationUnavailable(error)) throw error;
    console.warn(
      "[newsroom] El proveedor integrado rechazó generación (412); se usa el respaldo editorial configurado."
    );
    return invokeOpenAiFallback(params);
  }
}
