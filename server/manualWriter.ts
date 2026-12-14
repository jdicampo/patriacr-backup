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
 *
 * Fidelity over reinvention: the editor picked this story because of how the
 * source told it, so the draft follows the original's structure, order and
 * length and changes only the wording, enough for the text to be PatriaCR's
 * own. The earlier instruction to rewrite "from scratch, with a new angle"
 * produced short, unrecognisable notes and is explicitly ruled out.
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

export const WRITER_MODEL = "gpt-5.4-mini";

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
          "Bajada de 220 a 320 caracteres que sigue la entrada de la nota original explicada con palabras propias.",
      },
      body: {
        type: "string",
        description:
          "Cuerpo en markdown que sigue la nota original parrafo por parrafo y en el mismo orden, con la MISMA extension: si el material trae ocho parrafos, escribes ocho. Cada dato, cifra, nombre y declaracion textual del material aparece en el mismo lugar del relato. Cambias el fraseo (sinonimos, construccion de las oraciones, conectores) sin alterar el sentido ni recortar contenido. PROHIBIDO resumir, condensar u omitir parrafos. PROHIBIDO incluir enlaces, URLs, dominios ni la linea de fuente.",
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

export const buildSystem = () =>
  [
    "Eres el editor jefe de PatriaCR, un medio digital costarricense.",
    "Escribes notas periodisticas en español neutro de Costa Rica, con tono sobrio, verificable y sin sensacionalismo.",
    buildEditorialGuidelines(),
    "REGLA CRITICA DE HECHOS: el MATERIAL VERIFICADO que recibes es tu unica fuente de hechos.",
    "PROHIBIDO aportar hechos, cifras, fechas, nombres o declaraciones que no esten en ese material: tu memoria esta desactualizada y produciria informacion falsa.",
    "Solo si el material de verdad no alcanza escribes una nota mas corta; mientras haya material, lo aprovechas completo.",
    "REGLA CRITICA DE FIDELIDAD: tu trabajo es REDACTAR DE NUEVO la misma nota, no escribir otra distinta.",
    "Sigues el desarrollo del material de principio a fin, en su MISMO ORDEN y con su MISMA EXTENSION: mismo numero de parrafos y mismo nivel de detalle.",
    "Cada cifra, nombre, cargo, fecha, lugar y declaracion textual del material aparece en tu nota, en el mismo punto del relato.",
    "PROHIBIDO resumir, condensar dos parrafos en uno, omitir parrafos secundarios o quedarte solo con lo principal.",
    "PROHIBIDO cambiar el angulo de entrada o reordenar la nota: la apertura del material es tu apertura.",
    "Lo que si cambias es el FRASEO: sinonimos, otra construccion de las oraciones y otros conectores, para que el texto sea propio y no una copia literal.",
    "Las declaraciones entre comillas se reproducen textuales: una cita no se reescribe.",
    "No agregas parrafos de contexto ni de implicaciones que el material no traiga: tu nota tiene el mismo alcance que el original.",
    "REGLA CRITICA DE ENLACES: el cuerpo y la bajada NUNCA contienen enlaces, URLs, dominios ni sintaxis markdown de enlace.",
    "No escribes 'lea la nota original' ni menciones promocionales de otro sitio. La atribucion la agrega PatriaCR aparte.",
    "Nunca inventas declaraciones textuales ni cifras presentadas como oficiales.",
    "Cuando un dato no esta confirmado lo indicas con formulas como 'según reportes preliminares'.",
    "No usas emojis y no escribes en primera persona.",
  ].join(" ");

export const buildUser = (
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
    "Contenido de la nota original (siguelo parrafo por parrafo):",
    brief.facts.slice(0, 24000),
    "",
    sectionHint,
    "Redacta la version de PatriaCR de ESA MISMA nota.",
    "Recorre el material de principio a fin y escribe un parrafo por cada parrafo del original, en el mismo orden, conservando todos sus datos y sus citas textuales.",
    "Tu nota debe quedar de la misma extension que el material: si el material es largo, tu nota es larga. No la acortes ni la resumas.",
    "Cambia solo el fraseo para que el texto sea propio; no cambies el enfoque, el orden ni el alcance.",
    "El medio de origen se refiere a si mismo dentro de su nota (por ejemplo 'una grabacion a la que UNIVERSIDAD tuvo acceso' o 'CRHoy consulto'). NUNCA copies el nombre del medio ni escribas como si PatriaCR hubiera hecho esas gestiones: conserva el hecho y atribuyelo en tercera persona, por ejemplo 'una grabacion a la que tuvo acceso el medio que revelo el caso'.",
    "LENGUAJE LLANO: la nota la tiene que entender cualquier persona sin estudios en la materia. La primera vez que uses un termino juridico, medico, financiero o tecnico, explicalo ahi mismo con una aposicion breve. Ejemplos: 'pidio el sobreseimiento definitivo, es decir, el cierre del caso sin llegar a juicio'; 'quedo en prision preventiva, una medida temporal mientras se investiga'; 'presentaron una querella, la acusacion que hace directamente el ofendido'. No elimines el termino tecnico: conservalo y aclara que significa. Si el titular incluye el termino, la explicacion va en el primer parrafo. Evita el lenguaje de expediente ('de conformidad con lo dispuesto', 'la causa sub judice'): escribe como se habla.",
    "Termina siempre la nota con una frase y un parrafo completos. Si el material se corta a media frase, cierras tu nota con el ultimo hecho completo que si tengas y nunca reproduces el corte.",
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
    // Room for a long source article rendered at full length.
    maxTokens: 16000,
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
