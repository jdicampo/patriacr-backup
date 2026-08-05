/**
 * Turns an extracted `SourceBrief` into a PatriaCR draft.
 *
 * This is the counterpart of `server/newsroom.ts` for the manual flow. The
 * unattended newsroom picks its own stories out of RSS feeds; here the editor
 * has already chosen the story and supplied the material, so the model's job is
 * narrower: rewrite the supplied facts in PatriaCR's voice, and nothing else.
 *
 * The same hard constraint applies as in the automated pipeline — the model may
 * only use the facts it is given. Its own memory is out of date and would
 * silently turn an editor's fresh link into a stale, half-invented story.
 */

import { z } from "zod";
import {
  SECTIONS,
  SECTION_KEYS,
  type SectionKey,
} from "../shared/sections";
import {
  buildEditorialGuidelines,
  editorialNoteForSection,
} from "../shared/editorialLine";
import { invokeLLM } from "./_core/llm";
import { sanitizeBody } from "./newsroom";

export const WRITER_MODEL = "gpt-5-mini";

export type ManualDraft = {
  title: string;
  description: string;
  body: string;
  section: SectionKey;
  tags: string[];
  rating: number;
  /** Prompt for context artwork, used only when the editor supplies no image. */
  imagePrompt: string;
  /** Real people the story is about, for the free-photo lookup. */
  people: string[];
};

const DRAFT_SCHEMA = {
  name: "manual_draft",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "title",
      "description",
      "body",
      "section",
      "tags",
      "suggestedRating",
      "imagePrompt",
      "people",
    ],
    properties: {
      title: {
        type: "string",
        description:
          "Titular periodistico propio en español, maximo 110 caracteres, sin comillas y sin mayusculas sostenidas.",
      },
      description: {
        type: "string",
        description:
          "Bajada de 220 a 320 caracteres que explique el hecho principal con palabras propias.",
      },
      body: {
        type: "string",
        description:
          "Cuerpo en markdown, 4 a 6 parrafos, reescrito por completo. PROHIBIDO incluir enlaces, URLs, dominios ni la linea de fuente.",
      },
      section: {
        type: "string",
        enum: [...SECTION_KEYS],
        description: "Seccion de PatriaCR que corresponde al tema.",
      },
      tags: {
        type: "array",
        maxItems: 6,
        items: { type: "string" },
        description: "Etiquetas cortas en minusculas.",
      },
      suggestedRating: {
        type: "integer",
        minimum: 1,
        maximum: 5,
        description:
          "Relevancia editorial. 5 solo para hechos de gran impacto nacional o mundial.",
      },
      imagePrompt: {
        type: "string",
        description:
          "Descripcion en ingles de una escena de contexto para ilustrar la nota, sin personas identificables y sin texto.",
      },
      people: {
        type: "array",
        maxItems: 5,
        items: { type: "string" },
        description:
          "Nombres completos de personas reales protagonistas del hecho, tal como aparecen en el material.",
      },
    },
  },
} as const;

export const manualDraftSchema = z.object({
  title: z.string(),
  description: z.string(),
  body: z.string(),
  section: z.enum(SECTION_KEYS),
  tags: z.array(z.string()),
  rating: z.number().int().min(1).max(5),
  imagePrompt: z.string(),
  people: z.array(z.string()),
});

const buildSystem = () =>
  [
    "Eres el editor jefe de PatriaCR, un medio digital costarricense.",
    "Escribes notas periodisticas en español neutro de Costa Rica, con tono sobrio, verificable y sin sensacionalismo.",
    buildEditorialGuidelines(),
    "REGLA CRITICA DE HECHOS: el MATERIAL VERIFICADO que recibes es tu unica fuente de hechos.",
    "PROHIBIDO aportar hechos, cifras, fechas, nombres o declaraciones que no esten en ese material: tu memoria esta desactualizada y produciria informacion falsa.",
    "Si el material no alcanza para una nota completa, escribes una nota mas corta con lo que si esta confirmado.",
    "REGLA CRITICA DE ORIGINALIDAD: nunca copias ni parafraseas de cerca el texto del material.",
    "Reescribes la informacion con estructura, orden y vocabulario propios, cambiando el angulo de entrada.",
    "Puedes agregar contexto explicativo (como funciona una institucion, que significa un termino), nunca hechos nuevos.",
    "REGLA CRITICA DE ENLACES: el cuerpo y la bajada NUNCA contienen enlaces, URLs, dominios ni sintaxis markdown de enlace.",
    "No escribes 'lea la nota original' ni menciones promocionales de otro sitio. La atribucion la agrega PatriaCR aparte.",
    "Nunca inventas declaraciones textuales ni cifras presentadas como oficiales.",
    "Cuando un dato no esta confirmado lo indicas con formulas como 'según reportes preliminares'.",
    "No usas emojis y no escribes en primera persona.",
  ].join(" ");

const buildUser = (
  brief: { headline: string; facts: string; sourceName: string },
  preferredSection: SectionKey | undefined
) => {
  const sectionHint = preferredSection
    ? `El editor indico que la nota va en la seccion ${SECTIONS[preferredSection].label}. Respeta esa decision salvo que el material claramente no corresponda. ${editorialNoteForSection(preferredSection)}`
    : `Elige la seccion que mejor corresponda entre: ${SECTION_KEYS.map(
        key => `${key} (${SECTIONS[key].label})`
      ).join(", ")}.`;

  return [
    "MATERIAL VERIFICADO. Esta es tu UNICA fuente de hechos.",
    brief.headline ? `Titular original: ${brief.headline}` : "",
    brief.sourceName ? `Medio de origen: ${brief.sourceName}` : "",
    "Hechos:",
    brief.facts.slice(0, 12000),
    "",
    sectionHint,
    "Redacta UNA nota de PatriaCR con esos hechos.",
    "El cuerpo debe incluir contexto explicativo y las implicaciones para la audiencia costarricense, sin inventar hechos adicionales.",
    "No incluyas ningun enlace ni nombre de dominio en el titular, la bajada o el cuerpo.",
  ]
    .filter(Boolean)
    .join("\n");
};

const textOf = (result: Awaited<ReturnType<typeof invokeLLM>>): string => {
  const content = result.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map(part => (part.type === "text" ? part.text : "")).join("\n");
  }
  return "";
};

/** Minimum body length worth showing to an editor as a draft. */
export const MIN_DRAFT_BODY = 300;

/**
 * Writes the draft. Throws with a Spanish message when the material is too thin
 * to produce a publishable note, so the caller can tell the editor to supply
 * more evidence instead of publishing a stub.
 */
export async function writeManualDraft(options: {
  headline: string;
  facts: string;
  sourceName: string;
  section?: SectionKey;
}): Promise<ManualDraft> {
  const facts = options.facts.trim();
  if (facts.length < 120) {
    throw new Error(
      "El material aportado no contiene hechos suficientes para redactar una nota."
    );
  }

  const result = await invokeLLM({
    model: WRITER_MODEL,
    messages: [
      { role: "system", content: buildSystem() },
      {
        role: "user",
        content: buildUser(
          {
            headline: options.headline,
            facts,
            sourceName: options.sourceName,
          },
          options.section
        ),
      },
    ],
    responseFormat: { type: "json_schema", json_schema: DRAFT_SCHEMA as never },
    maxTokens: 8000,
  });

  const raw = textOf(result)
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error("La redaccion automatica devolvio una respuesta ilegible.");
  }

  const title = String(parsed.title ?? "").trim().slice(0, 290);
  const description = sanitizeBody(String(parsed.description ?? "")).slice(0, 800);
  const body = sanitizeBody(String(parsed.body ?? ""));

  if (!title || body.length < MIN_DRAFT_BODY) {
    throw new Error(
      "La nota redactada quedo incompleta. Aporte mas material de la fuente e intente de nuevo."
    );
  }

  const sectionCandidate = String(parsed.section ?? "");
  const section = (SECTION_KEYS as readonly string[]).includes(sectionCandidate)
    ? (sectionCandidate as SectionKey)
    : (options.section ?? "nacionales");

  const ratingRaw = Number(parsed.suggestedRating);
  const rating = Number.isFinite(ratingRaw)
    ? Math.min(5, Math.max(1, Math.round(ratingRaw)))
    : 3;

  return {
    title,
    description,
    body,
    section,
    tags: Array.isArray(parsed.tags)
      ? (parsed.tags as unknown[]).map(String).slice(0, 6)
      : [],
    rating,
    imagePrompt: String(parsed.imagePrompt ?? "").trim(),
    people: Array.isArray(parsed.people)
      ? (parsed.people as unknown[]).map(String).slice(0, 5)
      : [],
  };
}
