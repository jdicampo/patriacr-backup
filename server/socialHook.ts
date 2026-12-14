/**
 * Builds the caption that goes out with each post.
 *
 * The caption has one job: make someone stop scrolling and open the link in the
 * first comment. It must do that *without* becoming clickbait — the newsroom's
 * whole value is being trustworthy, so a hook that overpromises costs more than
 * the click is worth. Concretely: no invented facts, no withheld outcome the
 * story does not actually have, no shouting.
 *
 * The model is asked for the hook, but a deterministic fallback always exists:
 * if the model is unavailable or returns something unusable, the post still goes
 * out with a clean caption built from the headline. Distribution must never
 * depend on the model being up.
 */
import { invokeLLM } from "./_core/llm";
import { sectionLabel } from "../shared/sections";

export const HOOK_MODEL = "gpt-5.4-mini";

/** Upper bound for the caption, well under Facebook's limit. */
export const HOOK_MAX_CHARS = 420;

/** Hashtags are kept few and generic; per-story tags read as spam. */
const BASE_HASHTAGS = ["#CostaRica", "#PatriaCR"];

const SECTION_HASHTAG: Record<string, string> = {
  sucesos: "#Sucesos",
  nacionales: "#Nacionales",
  deportes: "#Deportes",
  internacionales: "#Internacionales",
  tecnologia: "#Tecnología",
  politica: "#Política",
  entretenimiento: "#Entretenimiento",
  negocios: "#Negocios",
};

export type HookInput = {
  title: string;
  description: string;
  section: string;
  /** Included so the caption can point at the comment explicitly. */
  linkInComment: boolean;
};

/** Collapses whitespace and trims, without touching the wording. */
const tidy = (value: string): string =>
  value.replace(/\s+/g, " ").trim();

/**
 * Strips the artefacts models add to short copy: surrounding quotes, a leading
 * "Titular:" label, trailing ellipses meant to fake suspense.
 */
export const cleanHookText = (raw: string): string => {
  let text = tidy(raw)
    .replace(/^["“”'']+|["“”'']+$/g, "")
    .replace(/^(titular|gancho|caption|texto)\s*:\s*/i, "")
    .replace(/\s*\.{3,}$/, "")
    .trim();
  if (text.length > HOOK_MAX_CHARS) {
    // Cut on a sentence boundary when there is one reasonably near the end.
    const clipped = text.slice(0, HOOK_MAX_CHARS);
    const lastStop = Math.max(
      clipped.lastIndexOf(". "),
      clipped.lastIndexOf("? "),
      clipped.lastIndexOf("! ")
    );
    text =
      lastStop > HOOK_MAX_CHARS * 0.6
        ? clipped.slice(0, lastStop + 1).trim()
        : `${clipped.trim()}.`;
  }
  return text;
};

/** Hashtag line appended to every caption. */
export const buildHashtags = (section: string): string => {
  const sectionTag = SECTION_HASHTAG[section];
  const tags = sectionTag
    ? [...BASE_HASHTAGS, sectionTag]
    : [...BASE_HASHTAGS];
  return tags.join(" ");
};

/** Line inviting the reader to the first comment. */
export const COMMENT_CTA = "Nota completa en el primer comentario.";

/**
 * Assembles the final caption from its parts. Kept separate from generation so
 * the exact same assembly is used for the model output and for the fallback.
 */
export const assembleCaption = (options: {
  hook: string;
  section: string;
  linkInComment: boolean;
}): string => {
  const parts = [cleanHookText(options.hook)];
  if (options.linkInComment) parts.push(COMMENT_CTA);
  parts.push(buildHashtags(options.section));
  return parts.filter(part => part.length > 0).join("\n\n");
};

/**
 * Caption built without the model: the headline, plus the first sentence of the
 * summary when it adds something. Never invents anything.
 */
export const buildFallbackHook = (input: HookInput): string => {
  const title = tidy(input.title);
  const summary = tidy(input.description);
  const firstSentence = summary.split(/(?<=[.!?])\s+/)[0] ?? "";
  const adds =
    firstSentence.length > 30 &&
    firstSentence.toLowerCase() !== title.toLowerCase();
  return adds ? `${title}\n\n${firstSentence}` : title;
};

const SYSTEM_PROMPT = `Eres el editor de redes sociales de Patria CR, un medio digital costarricense.

Tu tarea: escribir el texto que acompaña la imagen de una noticia en Facebook.

Reglas estrictas:
- Español de Costa Rica, natural y sobrio. Trato de usted, nunca tuteo.
- Entre 2 y 3 líneas cortas. Máximo 300 caracteres.
- Solo puedes usar datos que aparezcan en el titular o el resumen que recibes. Está prohibido inventar cifras, nombres, lugares o consecuencias.
- Nada de sensacionalismo: sin mayúsculas sostenidas, sin signos repetidos, sin "IMPERDIBLE", "ÚLTIMA HORA" ni "no vas a creer".
- No uses puntos suspensivos para fingir suspenso ni prometas algo que la noticia no contiene.
- No escribas hashtags ni enlaces; eso se agrega aparte.
- No repitas el titular palabra por palabra: aporta el ángulo que hace que a la gente le importe.

Devuelve únicamente el texto, sin comillas ni etiquetas.`;

const buildUserPrompt = (input: HookInput): string =>
  [
    `Sección: ${sectionLabel(input.section)}`,
    `Titular: ${tidy(input.title)}`,
    `Resumen: ${tidy(input.description)}`,
    "",
    "Escribe el texto para acompañar la imagen en Facebook.",
  ].join("\n");

/**
 * Produces the caption for a story. Always resolves: on any model problem it
 * returns the deterministic fallback, flagged so callers can tell them apart.
 */
export async function generateCaption(
  input: HookInput
): Promise<{ caption: string; usedModel: boolean }> {
  let hook = "";
  try {
    const result = await invokeLLM({
      model: HOOK_MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildUserPrompt(input) },
      ],
      maxTokens: 2000,
    });
    const content = result.choices?.[0]?.message?.content;
    hook =
      typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content
              .map(part => ("text" in part ? part.text : ""))
              .join(" ")
          : "";
  } catch (error) {
    console.error(
      "[socialHook] el modelo no pudo escribir el gancho:",
      error instanceof Error ? error.message : error
    );
  }

  const cleaned = cleanHookText(hook);
  // A hook shorter than this is almost always a refusal or a truncated reply.
  const usable = cleaned.length >= 40;
  return {
    caption: assembleCaption({
      hook: usable ? cleaned : buildFallbackHook(input),
      section: input.section,
      linkInComment: input.linkInComment,
    }),
    usedModel: usable,
  };
}
