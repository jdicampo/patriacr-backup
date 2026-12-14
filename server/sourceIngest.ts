/**
 * Turns whatever an editor pastes into `/crearnoticia` into a factual brief the
 * newsroom can write from.
 *
 * Three inputs are supported, in a fixed priority order that is an editorial
 * rule rather than an implementation detail:
 *
 *   1. A link to the original reporting. Always preferred, because the outlet,
 *      the publication date and the wording can all be audited later.
 *   2. A screenshot of the story. Read with a vision model when the page cannot
 *      be fetched (Meta walls Facebook/Instagram posts behind a login).
 *   3. A video of the story. Its audio narration is transcribed.
 *
 * The material ingested here is *evidence*, never publishable media: the
 * screenshot and the video are used to learn the facts and are then discarded
 * from the article record. Publishable media travels through a separate path.
 */

import { invokeLLM } from "./_core/llm";
import { normalizeSourceName } from "../shared/sections";
import { resolveModelMediaUrl } from "./mediaUrl";

/** Model used to read screenshots and video narration. */
export const INGEST_MODEL = "gpt-5.4-mini";

export type SourceKind = "link" | "screenshot" | "video";

export type SourceBrief = {
  /** Which input the facts came from. */
  kind: SourceKind;
  /** Headline as published by the original outlet, when discoverable. */
  headline: string;
  /** Plain-text account of the facts, used as the only permitted material. */
  facts: string;
  /** Bare domain of the outlet, e.g. "crhoy.com". Empty when unknown. */
  sourceName: string;
  /** Canonical link to the reporting, kept for auditing only. */
  sourceUrl: string;
  /** Publication instant of the original item when it could be determined. */
  publishedAt?: number;
  /** Real people the story is about, for free-photo lookup. */
  people: string[];
  /**
   * Prose description of the scene visible in the screenshot or video — place,
   * time of day, weather, objects, framing. Used to render a cover image that
   * matches what the source showed, without ever copying the capture itself.
   * Empty when the material carried no usable visual information.
   */
  scene?: string;
  /**
   * Set when the material was read but the model had reservations, or when a
   * link failed and an upload rescued the extraction. Unlike `problem`, this
   * does not stop the flow — the editor is simply told to double-check.
   */
  warning?: string;
  /** Set when the input could not be read; the caller must not invent content. */
  problem?: string;
};

/** Hosts whose post content Meta hides behind a login wall. */
const META_HOSTS = [
  "facebook.com",
  "fb.com",
  "fb.watch",
  "m.facebook.com",
  "web.facebook.com",
  "instagram.com",
  "instagr.am",
];

export const isMetaUrl = (raw: string): boolean => {
  try {
    const host = new URL(raw).hostname.replace(/^www\./, "").toLowerCase();
    return META_HOSTS.some(meta => host === meta || host.endsWith(`.${meta}`));
  } catch {
    return false;
  }
};

export const domainOf = (raw: string): string => {
  try {
    return new URL(raw).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

/** Strips tags, scripts and boilerplate so the model sees readable prose. */
export const htmlToText = (html: string): string => {
  let text = html;
  text = text.replace(/<script[\s\S]*?<\/script>/gi, " ");
  text = text.replace(/<style[\s\S]*?<\/style>/gi, " ");
  text = text.replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  text = text.replace(/<!--[\s\S]*?-->/g, " ");
  // Keep paragraph boundaries so the model can tell sentences apart.
  text = text.replace(/<\/(p|div|h[1-6]|li|br|section|article)>/gi, "\n");
  text = text.replace(/<[^>]+>/g, " ");
  text = text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
  return text.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
};

const metaTag = (html: string, property: string): string => {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`,
      "i"
    ),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return "";
};

export type FetchedPage = {
  html: string;
  title: string;
  description: string;
  text: string;
  publishedAt?: number;
};

/** Downloads a page with a browser-like user agent and a hard timeout. */
export async function fetchPage(
  url: string,
  timeoutMs = 15000
): Promise<FetchedPage | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "accept-language": "es-CR,es;q=0.9,en;q=0.8",
        accept: "text/html,application/xhtml+xml",
      },
    });
    if (!response.ok) return undefined;
    const html = await response.text();
    if (!html.trim()) return undefined;

    const published =
      metaTag(html, "article:published_time") ||
      metaTag(html, "og:published_time") ||
      metaTag(html, "datePublished") ||
      metaTag(html, "date");
    const publishedAt = published ? Date.parse(published) : NaN;

    return {
      html,
      title:
        metaTag(html, "og:title") ||
        metaTag(html, "twitter:title") ||
        (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim(),
      description:
        metaTag(html, "og:description") ||
        metaTag(html, "twitter:description") ||
        metaTag(html, "description"),
      text: htmlToText(html),
      publishedAt: Number.isFinite(publishedAt) ? publishedAt : undefined,
    };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
};

const BRIEF_SCHEMA = {
  name: "source_brief",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "headline",
      "facts",
      "outlet",
      "people",
      "readable",
      "problem",
      "scene",
    ],
    properties: {
      headline: {
        type: "string",
        description:
          "Titular tal como aparece en el material. Cadena vacia si no se distingue.",
      },
      facts: {
        type: "string",
        description:
          "TRANSCRIPCION ESTRUCTURADA Y COMPLETA del material, no un resumen. Recorre la nota original de principio a fin y reproduce TODO su desarrollo en el mismo orden en que aparece: cada parrafo con su contenido, todos los nombres, cargos, cifras, fechas, lugares y las declaraciones textuales completas entre comillas. No omitas parrafos secundarios ni el contexto que da la propia nota. No condenses varios parrafos en una linea. Prohibido agregar informacion que no este en el material. Cadena vacia si el material no es legible.",
      },
      outlet: {
        type: "string",
        description:
          "Medio o cuenta que publico la informacion, como dominio o nombre visible. Cadena vacia si no aparece.",
      },
      people: {
        type: "array",
        maxItems: 5,
        items: { type: "string" },
        description:
          "Nombres completos de personas reales mencionadas como protagonistas.",
      },
      readable: {
        type: "boolean",
        description:
          "true solo si el material contiene hechos noticiosos concretos y suficientes para redactar una nota.",
      },
      problem: {
        type: "string",
        description:
          "Cuando readable es false, explica en español que falto: pantalla de inicio de sesion, imagen ilegible, sin texto, etc.",
      },
      scene: {
        type: "string",
        description:
          "Solo para pantallazos y videos: describe en prosa la ESCENA FOTOGRAFICA visible (lugar, tipo de sitio, hora del dia, clima, vehiculos, objetos, cantidad de personas, tipo de plano). No describas la interfaz de la aplicacion, ni botones, ni barras, ni texto en pantalla. No describas rasgos faciales ni identifiques a nadie. Cadena vacia si la imagen no muestra una escena fotografica.",
      },
    },
  },
} as const;

type BriefPayload = {
  headline?: string;
  facts?: string;
  outlet?: string;
  people?: string[];
  readable?: boolean;
  problem?: string;
  scene?: string;
  /**
   * Set when the model's answer arrived cut off. A truncated answer is a very
   * different failure from "the material was illegible", and conflating the two
   * was the reason a perfectly readable capture reported "no se pudo leer".
   */
  truncated?: boolean;
};

/**
 * Pulls one string field out of a JSON fragment that may be cut off mid-value.
 *
 * Walks the characters after `"field":` honouring escapes, so an unterminated
 * string still yields everything transcribed up to the cut. This is what makes a
 * truncated answer usable instead of discarded.
 */
const salvageString = (raw: string, field: string): string => {
  const key = `"${field}"`;
  const at = raw.indexOf(key);
  if (at === -1) return "";
  let i = raw.indexOf('"', at + key.length + 1);
  // The value must start with a quote; anything else (null, number) is not a
  // string field we can rescue.
  const colon = raw.indexOf(":", at + key.length);
  if (colon === -1 || i === -1 || i < colon) return "";
  i += 1;
  let out = "";
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === "\\") {
      const next = raw[i + 1];
      if (next === undefined) break;
      const escapes: Record<string, string> = {
        n: "\n",
        t: "\t",
        r: "\r",
        '"': '"',
        "\\": "\\",
        "/": "/",
      };
      out += escapes[next] ?? next;
      i += 2;
      continue;
    }
    if (ch === '"') return out;
    out += ch;
    i += 1;
  }
  // Ran off the end: the value was truncated, but what we gathered is real.
  return out;
};

const parseBrief = (raw: string): BriefPayload => {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    return JSON.parse(cleaned) as BriefPayload;
  } catch {
    // The answer is not valid JSON — almost always because it was cut off while
    // the model was still writing. Rescue the fields that did arrive rather than
    // throwing away a complete transcription over a missing closing brace.
    const facts = salvageString(cleaned, "facts");
    const headline = salvageString(cleaned, "headline");
    if (!facts && !headline) return { truncated: cleaned.length > 0 };
    return {
      headline,
      facts,
      outlet: salvageString(cleaned, "outlet"),
      scene: salvageString(cleaned, "scene"),
      // A rescued answer never carries a trustworthy `readable` flag, so we let
      // the length of the transcription speak for itself downstream.
      readable: undefined,
      truncated: true,
    };
  }
};

/**
 * Token budget for a single read.
 *
 * `invokeLLM` forwards this as `max_tokens`, which on the GPT-5 family *includes*
 * the reasoning tokens spent before the answer is written. Measured on a real
 * screenshot, reasoning alone consumes 1400-2050 tokens and varies between
 * identical calls, so the old 4000 left a margin thin enough to truncate the
 * JSON intermittently. This budget keeps the visible answer safe.
 */
const READ_MAX_TOKENS = 16000;

const textOf = (result: Awaited<ReturnType<typeof invokeLLM>>): string => {
  const content = result.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map(part => (part.type === "text" ? part.text : ""))
      .join("\n");
  }
  return "";
};

/**
 * A read that comes back with no content at all is an infrastructure failure —
 * unreachable media, a refused request — not an illegible source. It must raise,
 * so the caller never tells the editor their capture was unreadable when the
 * model never actually saw it.
 */
const assertModelAnswered = (text: string, what: string): string => {
  if (text.trim().length === 0) {
    throw new Error(
      `La lectura de ${what} no devolvio contenido. El material no llego al lector automatico.`
    );
  }
  return text;
};

const EXTRACTOR_SYSTEM = [
  "Eres un asistente de redaccion que EXTRAE hechos de material periodistico.",
  "Tu unica tarea es reportar lo que el material dice, de forma COMPLETA y en el MISMO ORDEN.",
  "No resumes ni condensas: quien lea tu extraccion debe poder reconstruir la nota original completa, con todos sus parrafos, datos y declaraciones textuales.",
  "Conservas la secuencia narrativa del original: lo que la nota cuenta primero lo reportas primero.",
  "Reproduces las declaraciones textuales palabra por palabra, entre comillas, con el nombre y cargo de quien habla.",
  "PROHIBIDO agregar hechos, cifras, fechas, nombres o declaraciones que no aparezcan en el material.",
  "PROHIBIDO completar la informacion con lo que recuerdes de tu entrenamiento.",
  "Si el material es ilegible, esta vacio, o solo muestra una pantalla de inicio de sesion, marcas readable en false y explicas el problema.",
  "Nunca inventes un titular ni un medio que no aparezca.",
].join(" ");

/** Reads the facts out of an article page's text. */
async function briefFromText(
  page: FetchedPage,
  url: string
): Promise<BriefPayload> {
  // Generous window: the writer is asked to match the original's length, so the
  // extractor must see the whole article, not a truncated head.
  const body = page.text.slice(0, 24000);
  const result = await invokeLLM({
    model: INGEST_MODEL,
    messages: [
      { role: "system", content: EXTRACTOR_SYSTEM },
      {
        role: "user",
        content: [
          `Extrae el contenido completo de esta pagina de noticias.`,
          `En 'facts' reproduce el desarrollo entero de la nota, parrafo por parrafo y en el mismo orden, con todas las cifras y las citas textuales completas. No resumas.`,
          `URL: ${url}`,
          page.title ? `Titulo declarado: ${page.title}` : "",
          page.description ? `Bajada declarada: ${page.description}` : "",
          "",
          "CONTENIDO DE LA PAGINA:",
          body,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
    responseFormat: { type: "json_schema", json_schema: BRIEF_SCHEMA as never },
    maxTokens: READ_MAX_TOKENS,
  });
  return parseBrief(assertModelAnswered(textOf(result), "la pagina"));
}

/**
 * Reads the facts out of a screenshot with the vision model.
 *
 * Two passes, because a single cautious refusal used to sink the whole flow. The
 * first pass asks normally; the second insists that partial text still counts,
 * which is the common case with cropped social posts.
 */
async function briefFromImage(
  imageUrl: string,
  insist = false
): Promise<BriefPayload> {
  // Storage paths are site-relative and unreachable from the provider's network,
  // so they must be signed into absolute URLs before the read.
  const fetchable = await resolveModelMediaUrl(imageUrl);
  if (!fetchable) {
    throw new Error(
      `No se pudo preparar el pantallazo para su lectura (${imageUrl.slice(0, 80)}).`
    );
  }

  const instructions = insist
    ? [
        "Esta imagen es un pantallazo de una noticia o de una publicacion en redes.",
        "Un intento anterior la descarto. Vuelve a mirarla con cuidado.",
        "Transcribe TODO texto que alcances a leer, aunque este recortado, en baja resolucion o mezclado con elementos de la aplicacion.",
        "Un titular con dos o tres frases YA ES SUFICIENTE: marca readable en true y ponlo en facts.",
        "Solo marca readable en false si de verdad no hay ni una palabra legible, o si la imagen unicamente muestra una pantalla de inicio de sesion o un error.",
        "Se breve en scene: una o dos frases bastan. Lo importante es transcribir el texto completo.",
      ]
    : [
        "Esta imagen es un pantallazo de una noticia o de una publicacion en redes.",
        "Transcribe y organiza los hechos que se leen en la imagen, incluido el titular y la bajada.",
        "Cuenta como hechos utiles incluso un titular corto con su bajada: en ese caso readable es true.",
        "Si aparece el nombre del medio o de la cuenta, reportalo en outlet.",
        "Ademas, en scene describe la fotografia que acompana la publicacion: lugar, hora del dia, clima, vehiculos u objetos y tipo de plano. Nada de interfaz ni de rostros.",
        "Marca readable en false solo si no hay texto legible o si la imagen solo muestra una pantalla de inicio de sesion.",
      ];

  const result = await invokeLLM({
    model: INGEST_MODEL,
    messages: [
      { role: "system", content: EXTRACTOR_SYSTEM },
      {
        role: "user",
        content: [
          { type: "text", text: instructions.join(" ") },
          { type: "image_url", image_url: { url: fetchable, detail: "high" } },
        ],
      },
    ],
    responseFormat: { type: "json_schema", json_schema: BRIEF_SCHEMA as never },
    maxTokens: READ_MAX_TOKENS,
  });
  return parseBrief(assertModelAnswered(textOf(result), "el pantallazo"));
}

/** Reads the facts out of a video's narration. */
async function briefFromVideo(videoUrl: string): Promise<BriefPayload> {
  const fetchable = await resolveModelMediaUrl(videoUrl);
  if (!fetchable) {
    throw new Error(
      `No se pudo preparar el video para su lectura (${videoUrl.slice(0, 80)}).`
    );
  }

  const result = await invokeLLM({
    model: INGEST_MODEL,
    messages: [
      { role: "system", content: EXTRACTOR_SYSTEM },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: [
              "Este video es material periodistico.",
              "Escucha la narracion y lee los rotulos en pantalla para extraer los hechos.",
              "Ademas, en scene describe la escena que se ve: lugar, hora del dia, clima, vehiculos u objetos y tipo de plano. Nada de interfaz ni de rostros.",
              "Si no se distingue informacion noticiosa concreta, marca readable en false.",
            ].join(" "),
          },
          {
            type: "file_url",
            file_url: { url: fetchable, mime_type: "video/mp4" },
          },
        ],
      },
    ],
    responseFormat: { type: "json_schema", json_schema: BRIEF_SCHEMA as never },
    maxTokens: READ_MAX_TOKENS,
  });
  return parseBrief(assertModelAnswered(textOf(result), "el video"));
}

/**
 * Signals that a Meta post could not be read automatically. The caller surfaces
 * this to the editor so they can paste a screenshot instead — we never fall back
 * to writing from the model's memory.
 */
export const META_BLOCKED_MESSAGE =
  "Facebook e Instagram bloquean la lectura automatica de publicaciones. Suba un pantallazo de la publicacion en la seccion de fuente para que la nota se redacte con el contenido real.";

export type IngestInput = {
  link?: string;
  /** Public URL of the uploaded screenshot (evidence only, never published). */
  screenshotUrl?: string;
  /** Public URL of the uploaded source video (evidence only, never published). */
  videoUrl?: string;
  /** Text the editor pasted by hand as a last resort. */
  pastedText?: string;
};

/**
 * Builds the factual brief. The link is always attempted first; the screenshot
 * and video are fallbacks for material that cannot be fetched.
 */
export async function ingestSource(
  input: IngestInput
): Promise<SourceBrief> {
  const link = (input.link ?? "").trim();
  const empty: SourceBrief = {
    kind: "link",
    headline: "",
    facts: "",
    sourceName: "",
    sourceUrl: link,
    people: [],
  };

  // --- 1. The link, always the preferred source of facts. -------------------
  if (link) {
    const meta = isMetaUrl(link);
    const page = meta ? undefined : await fetchPage(link);

    if (page && page.text.length > 400) {
      const brief = await briefFromText(page, link);
      if (brief.readable && (brief.facts ?? "").trim().length > 120) {
        return {
          kind: "link",
          headline: (brief.headline || page.title || "").trim(),
          facts: (brief.facts ?? "").trim(),
          sourceName:
            normalizeSourceName(brief.outlet || domainOf(link)) ||
            domainOf(link),
          sourceUrl: link,
          publishedAt: page.publishedAt,
          people: Array.isArray(brief.people) ? brief.people.slice(0, 5) : [],
        };
      }
    }

    // The link could not be read. Fall through to the uploaded evidence, and
    // remember why, so the editor gets an honest explanation.
    const linkProblem = meta
      ? META_BLOCKED_MESSAGE
      : "No se pudo leer el contenido del enlace (el sitio lo bloquea o no devolvio texto).";

    const fallback = await ingestUploads(input, link);
    if (fallback) {
      // The link failed but the uploaded evidence rescued the extraction. Keep
      // the reason visible so the editor knows the note came from the capture.
      if (fallback.facts) {
        return {
          ...fallback,
          warning: fallback.warning
            ? `${linkProblem} ${fallback.warning}`
            : linkProblem,
        };
      }
      // The uploads failed too: report the more specific of the two problems.
      return {
        ...fallback,
        problem: fallback.problem
          ? `${linkProblem} Ademas, el material subido no pudo leerse: ${fallback.problem}`
          : linkProblem,
      };
    }

    return { ...empty, problem: linkProblem };
  }

  // --- 2/3. No link at all: read the uploaded evidence. ---------------------
  const fromUploads = await ingestUploads(input, "");
  if (fromUploads) return fromUploads;

  if (input.screenshotUrl || input.videoUrl) {
    return {
      ...empty,
      kind: input.screenshotUrl ? "screenshot" : "video",
      problem:
        "No se pudo leer texto noticioso en el material subido. Verifique que el pantallazo incluya el titular y el cuerpo de la nota, o pegue el texto a mano en el campo de texto pegado.",
    };
  }

  return {
    ...empty,
    problem:
      "Debe aportar al menos un enlace, un pantallazo o un video de la noticia.",
  };
}

/**
 * Minimum amount of prose that counts as a usable account of the facts.
 *
 * Uploads get a lower bar than fetched pages on purpose. A screenshot of a
 * social post often carries only a headline plus one or two sentences — around
 * 40-70 characters of real facts — and rejecting that was the reason a perfectly
 * legible capture produced no note at all. The writer downstream is forbidden
 * from inventing anything, so a short brief yields a short note rather than a
 * fabricated one.
 */
export const MIN_UPLOAD_FACTS = 40;

/** Whether a brief carries enough substance to write from. */
export const briefIsUsable = (
  brief: { facts?: string; readable?: boolean },
  minLength = MIN_UPLOAD_FACTS
): boolean => {
  const facts = (brief.facts ?? "").trim();
  if (facts.length < minLength) return false;
  // `readable: false` stops being a veto once there is substantial prose: the
  // model sometimes hedges on a cropped capture while still transcribing the
  // story correctly. Below double the threshold we still trust its judgement.
  if (brief.readable === false && facts.length < minLength * 2) return false;
  return true;
};

/** Tries the screenshot (twice), then the video, then hand-pasted text. */
async function ingestUploads(
  input: IngestInput,
  link: string
): Promise<SourceBrief | undefined> {
  const attempts: Array<{
    kind: SourceKind;
    run: () => Promise<BriefPayload>;
  }> = [];

  if (input.screenshotUrl) {
    attempts.push({
      kind: "screenshot",
      run: () => briefFromImage(input.screenshotUrl as string),
    });
    // Second, more insistent pass over the same capture.
    attempts.push({
      kind: "screenshot",
      run: () => briefFromImage(input.screenshotUrl as string, true),
    });
  }
  if (input.videoUrl) {
    attempts.push({
      kind: "video",
      run: () => briefFromVideo(input.videoUrl as string),
    });
  }

  let lastProblem = "";
  let sawTruncation = false;

  for (const attempt of attempts) {
    try {
      const brief = await attempt.run();
      if (brief.truncated) sawTruncation = true;
      if (briefIsUsable(brief)) {
        const facts = (brief.facts ?? "").trim();
        return {
          kind: attempt.kind,
          headline: (brief.headline ?? "").trim(),
          facts,
          sourceName:
            normalizeSourceName(brief.outlet || domainOf(link)) ||
            domainOf(link),
          sourceUrl: link,
          people: Array.isArray(brief.people) ? brief.people.slice(0, 5) : [],
          scene: (brief.scene ?? "").trim() || undefined,
          warning:
            brief.truncated
              ? "La lectura se corto antes de terminar y la nota se redacto con los hechos que si alcanzaron a transcribirse. Compare con la fuente antes de publicar."
              : brief.readable === false
              ? "El material se leyo con dificultad. Revise el borrador con cuidado antes de publicar."
              : facts.length < MIN_UPLOAD_FACTS * 2
                ? "El material aportaba pocos hechos. La nota es breve a proposito: no se agrego nada que no estuviera en la fuente."
                : undefined,
        };
      }
      if ((brief.problem ?? "").trim()) lastProblem = brief.problem as string;
    } catch (error) {
      console.error(
        `[ingest] ${attempt.kind} fallo:`,
        error instanceof Error ? error.message : error
      );
    }
  }

  // Hand-pasted text is the last resort. Its bar is also lowered, since the
  // editor typed it deliberately and is accountable for it.
  const pasted = (input.pastedText ?? "").trim();
  if (pasted.length >= MIN_UPLOAD_FACTS) {
    return {
      kind: "screenshot",
      headline: "",
      facts: pasted,
      sourceName: normalizeSourceName(domainOf(link)) || domainOf(link),
      sourceUrl: link,
      people: [],
    };
  }

  // Nothing usable. Hand back the model's own explanation when it gave one, so
  // the editor learns whether the capture was unreadable or merely empty.
  if (lastProblem) {
    return {
      kind: input.videoUrl && !input.screenshotUrl ? "video" : "screenshot",
      headline: "",
      facts: "",
      sourceName: "",
      sourceUrl: link,
      people: [],
      problem: lastProblem,
    };
  }

  // No explanation from the model, but we did see a cut-off answer: say so
  // instead of blaming the capture, which reads as if the image were unusable.
  if (sawTruncation) {
    return {
      kind: input.videoUrl && !input.screenshotUrl ? "video" : "screenshot",
      headline: "",
      facts: "",
      sourceName: "",
      sourceUrl: link,
      people: [],
      problem:
        "La lectura del material se interrumpio antes de terminar. Vuelva a intentar; si persiste, recorte el pantallazo para que muestre solo la nota.",
    };
  }

  return undefined;
}
