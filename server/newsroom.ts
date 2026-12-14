import {
  SECTIONS,
  SECTION_KEYS,
  CONFIG_KEYS,
  normalizeSourceName,
  type SectionKey,
} from "../shared/sections";
import { generateImage } from "./_core/imageGeneration";
import { findFreePhoto } from "./freeImages";
import { stripOutletVoice } from "./outletVoice";
import { stripAiDisclosure } from "./aiDisclosure";
import { normalizeSubheadings } from "./subheadings";
import {
  approvalReason,
  DEFAULT_REVIEW_SOURCES,
  requiresApproval,
} from "../shared/reviewSources";
import { reviewReadability } from "./readability";
import { invokeNewsroomLLM } from "./newsroomLlm";
import { verifyDraft, type FactCheckVerdict } from "./factCheck";
import {
  buildEditorialGuidelines,
  editorialNoteForSection,
  PRIORITY_BLOC,
  SCRUTINISED_ACTORS,
} from "../shared/editorialLine";
import {
  buildUniqueSlug,
  getConfigMap,
  insertArticle,
  listRecentTitles,
  updateArticle,
} from "./newsroomDb";
import { applyInitialSourceRating } from "../shared/sourceRatings";
import {
  collectFreshItems,
  DEFAULT_FRESHNESS_HOURS,
  type FeedItem,
} from "./newsFeeds";
import {
  ARTICLE_TEXT_LIMIT,
  enrichItemsWithFullText,
  type EnrichedFeedItem,
  hasUsableMaterial,
} from "./feedArticle";

/** The model is fixed by product requirement — do not substitute. */
export const NEWSROOM_MODEL = "gpt-5.4-mini";

/**
 * The readability rewrite only matters before an unattended publication. When
 * images are intentionally manual, every automated note remains pending and the
 * editor can review its wording before publishing; spending extra model calls in
 * that state only makes the scheduled callback slower.
 */
export const shouldRunAutomaticReadability = (
  autoPublish: boolean,
  withImages: boolean
): boolean => autoPublish && withImages;

/**
 * Openings that mark a line as image metadata rather than a headline, plus the
 * wire-service credits that give a caption away even mid-sentence.
 */
const CAPTION_TITLE_PATTERNS = [
  /^\s*(?:imagen|imágenes|imagenes|foto|fotografía|fotografia|video|vídeo|captura|ilustración|ilustracion|archivo)\s*[:\-–]/i,
  /^\s*\(?\s*(?:foto|fotografía|fotografia|imagen)\s+(?:de|por|:)/i,
  /\((?:foto|imagen|fotografía|fotografia)\s+de\s+[^)]+\)/i,
  /\b(?:AFP|Getty Images|Reuters|EFE|AP Photo|Bloomberg|Shutterstock)\b/,
];

/**
 * Whether a proposed headline is really a photo caption.
 *
 * Also catches the trailing "(contexto)" marker, which the pipeline itself adds
 * to illustrative images: a headline should never carry it, so its presence means
 * image metadata reached the title field.
 */
export const isCaptionLikeTitle = (title: string): boolean => {
  const value = (title ?? "").trim();
  if (!value) return false;
  if (CAPTION_TITLE_PATTERNS.some(pattern => pattern.test(value))) return true;
  return /\(\s*(?:contexto|ilustrativa|referencia|archivo)\s*\)\s*$/i.test(value);
};

/**
 * How many of a section's fresh items get their full article downloaded.
 *
 * The model only writes `perSection` notes out of the list, so reading every
 * ingested item would spend network time on material that is never used. Ten
 * covers the top of the list with room for the writer to skip a story.
 */
export const MATERIAL_READ_LIMIT = 10;

export type NewsroomSlot =
  | "morning"
  | "midday"
  | "night"
  | "executive"
  | "manual";

export const SLOT_LABELS: Record<NewsroomSlot, string> = {
  morning: "Edicion de la mañana",
  midday: "Edicion de mediodia",
  night: "Edicion de la noche",
  executive: "Ronda de agenda del Ejecutivo",
  manual: "Corrida manual",
};

/**
 * The two-hourly `executive` round only covers the Executive's own agenda and
 * the priority bloc, so it writes into these sections regardless of the batch
 * the caller requests.
 */
export const EXECUTIVE_SLOT_SECTIONS: SectionKey[] = ["politica", "nacionales"];

/** Minimum rating for the executive round, so its stories lead the front page. */
export const EXECUTIVE_SLOT_RATING = 5;

type DraftPayload = {
  title: string;
  description: string;
  body: string;
  tags: string[];
  imagePrompt: string;
  suggestedRating: number;
  /**
   * Real people the story is about. Used to look for a freely licensed
   * photograph of them; never to synthesise a face.
   */
  people?: string[];
  /** Bare domain of the outlet that reported the underlying facts. */
  sourceName?: string;
  /**
   * 1-based index of the ingested headline this draft is based on. The model
   * must state which real item it used; drafts that cite none are discarded.
   */
  sourceIndex?: number;
};

const DRAFT_SCHEMA = {
  name: "news_drafts",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["articles"],
    properties: {
      articles: {
        type: "array",
        minItems: 0,
        maxItems: 5,
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "title",
            "description",
            "body",
            "tags",
            "imagePrompt",
            "suggestedRating",
            "people",
            "sourceName",
            "sourceIndex",
          ],
          properties: {
            title: {
              type: "string",
              description:
                "Titular periodistico en español, maximo 110 caracteres, sin comillas.",
            },
            description: {
              type: "string",
              description:
                "Bajada o resumen de 220 a 320 caracteres que explique el hecho principal.",
            },
            body: {
              type: "string",
              description:
                "Cuerpo de la nota en markdown que sigue el material de la fuente parrafo por parrafo y en el mismo orden, con la MISMA extension y el MISMO nivel de detalle: si el material trae ocho parrafos, escribes ocho. Todos los datos, cifras, nombres y declaraciones textuales del material aparecen en el mismo punto del relato. Cambias el fraseo (sinonimos, construccion de las oraciones, conectores) para que el texto sea propio, sin resumir, condensar ni omitir parrafos. Si la nota pasa de seis parrafos, la divides con subtitulos cortos entre asteriscos en linea aparte, por ejemplo *Que dice el informe*. PROHIBIDO incluir enlaces, URLs, dominios, sintaxis markdown de enlace, o la linea de fuente: la atribucion va aparte en sourceName.",
            },
            tags: {
              type: "array",
              minItems: 2,
              maxItems: 5,
              items: { type: "string" },
            },
            imagePrompt: {
              type: "string",
              description:
                "Descripción en ingles de una fotografia editorial del CONTEXTO de la nota (lugar, objetos, ambiente, actividad), sin texto ni logos y SIN PERSONAS IDENTIFICABLES ni rostros en primer plano. Nunca describas la cara de una persona concreta.",
            },
            people: {
              type: "array",
              maxItems: 3,
              items: { type: "string" },
              description:
                "Nombres propios completos de las personas reales protagonistas de la nota, en orden de importancia. Lista vacia si la nota no trata sobre personas identificables. Solo nombres de personas, nunca equipos, instituciones ni lugares.",
            },
            suggestedRating: {
              type: "integer",
              description:
                "Relevancia editorial de 1 a 5, donde 5 es apertura de portada.",
            },
            sourceName: {
              type: "string",
              description:
                "Solo el dominio simple del medio que reporto los hechos, por ejemplo 'nacion.com' o 'reuters.com'. Sin http, sin www, sin ruta, sin corchetes.",
            },
            sourceIndex: {
              type: "integer",
              description:
                "Numero del titular de la lista MATERIAL DISPONIBLE en el que se basa esta nota. Obligatorio. Nunca inventes un numero que no este en la lista.",
            },
          },
        },
      },
    },
  },
} as const;

const dateInCostaRica = () => {
  const formatter = new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  return formatter.format(new Date());
};

export const buildSystemPrompt = () =>
  [
    "Eres el editor jefe de PatriaCR, un medio digital costarricense.",
    "Escribes notas periodisticas en español neutro de Costa Rica, con tono sobrio, verificable y sin sensacionalismo.",
    buildEditorialGuidelines(),
    "REGLA CRITICA DE ACTUALIDAD: solo puedes redactar sobre los hechos que aparecen en la lista MATERIAL DISPONIBLE que recibes en cada encargo.",
    "Ese material son titulares reales publicados por medios en las ultimas horas. Es tu unica fuente de hechos.",
    "PROHIBIDO aportar noticias, hechos, cifras, fechas o declaraciones que recuerdes de tu entrenamiento: tu conocimiento interno esta desactualizado y produciria noticias viejas.",
    "Si el material disponible no alcanza para la cantidad de notas solicitada, entregas menos notas. Nunca rellenas con hechos recordados.",
    "Si la lista viene vacia, devuelves un arreglo vacio.",
    "REGLA CRITICA DE FIDELIDAD: tu trabajo es REDACTAR DE NUEVO la misma nota del material, no escribir otra distinta.",
    "Sigues el desarrollo del material de principio a fin, en su MISMO ORDEN y con su MISMA EXTENSION: mismo numero de parrafos y mismo nivel de detalle.",
    "Cada cifra, nombre, cargo, fecha, lugar y declaracion textual del material aparece en tu nota, en el mismo punto del relato.",
    "PROHIBIDO resumir, condensar dos parrafos en uno, omitir parrafos secundarios o quedarte solo con lo principal.",
    "PROHIBIDO cambiar el angulo de entrada o reordenar la nota: la apertura del material es tu apertura.",
    "Lo que si cambias es el FRASEO: sinonimos, otra construccion de las oraciones y otros conectores, para que el texto sea propio y no una copia literal del medio de origen.",
    "Las declaraciones entre comillas se reproducen textuales: una cita no se reescribe.",
    "No agregas parrafos de contexto ni de implicaciones que el material no traiga: tu nota tiene el mismo alcance que el original.",
    "REGLA CRITICA DE ENLACES: el cuerpo de la nota NUNCA contiene enlaces, URLs, dominios ni sintaxis markdown de enlace.",
    "No escribes frases como 'lea la nota original', 'segun investing.com' ni ninguna mencion promocional de otro sitio dentro del cuerpo.",
    "La atribucion al medio de origen va exclusivamente en el campo sourceName y PatriaCR la muestra como un credito discreto al final.",
    "Nunca inventas declaraciones textuales atribuidas a personas reales ni cifras falsas presentadas como oficiales.",
    "Cuando un dato no esta confirmado lo indicas con formulas como 'según reportes preliminares' o 'de acuerdo con la información disponible'.",
    "No usas emojis, no usas primera persona y no escribes titulares en mayusculas sostenidas.",
  ].join(" ");

export const buildUserPrompt = (
  section: SectionKey,
  slot: NewsroomSlot,
  count: number,
  recentTitles: string[],
  items: FeedItem[]
) => {
  const definition = SECTIONS[section];
  const geo =
    definition.scope === "costa-rica"
      ? "Los temas deben ocurrir en Costa Rica o afectar directamente a Costa Rica. Menciona provincias, cantones o instituciones costarricenses cuando corresponda."
      : "Los temas son de alcance internacional. Cuando sea pertinente explica brevemente el impacto o la lectura para Costa Rica y Centroamerica.";

  const avoid =
    recentTitles.length > 0
      ? `Evita repetir estos temas ya públicados: ${recentTitles
          .slice(0, 10)
          .map(title => `"${title}"`)
          .join("; ")}.`
      : "";

  // Section-level editorial guidance (Política, Internacionales, Negocios).
  const sectionNote = editorialNoteForSection(section);

  // The two-hourly round has a narrower brief than the regular editions.
  const executiveBrief =
    slot === "executive"
      ? [
          `RONDA ESPECIAL DE AGENDA DEL EJECUTIVO. En esta corrida cubres unicamente uno de estos ejes:`,
          `1. Gestion del Poder Ejecutivo costarricense: obras entregadas, anuncios, inversion, indicadores, avances en seguridad o economia.`,
          `2. Denuncias o señalamientos que el Poder Ejecutivo o ${PRIORITY_BLOC} presenten contra otro poder del Estado o contra un partido politico. Es un hecho noticioso de primer orden.`,
          `3. Agenda legislativa de ${PRIORITY_BLOC}: proyectos que impulsan, votos y posiciones.`,
          `4. Fiscalizacion de ${SCRUTINISED_ACTORS.slice(0, 3).join(", ")} y de sus figuras (${SCRUTINISED_ACTORS.slice(3).join(", ")}): propuestas, votos, cifras y contradicciones, SIEMPRE con cita textual verificable de lo que dijeron realmente.`,
          `Estas notas encabezan la portada, asi que su calificacion sugerida es 5.`,
          `Si en este momento no existe un hecho real y verificable en ninguno de esos cuatro ejes, devuelves un arreglo vacio. Preferimos no publicar antes que forzar una nota.`,
        ].join("\n")
      : "";

  // The ingested headlines are the only permitted source of facts.
  const material = [
    "MATERIAL DISPONIBLE (notas reales publicadas en las ultimas horas).",
    "Esta es tu UNICA fuente de hechos. Cada nota debe basarse en uno de estos numeros y declararlo en sourceIndex.",
    "Cuando un item trae 'Nota original', ese es el texto que debes seguir parrafo por parrafo.",
    ...items.map((item, index) => {
      const hours = Math.max(
        0,
        Math.round((Date.now() - item.publishedAt) / 3600000)
      );
      const age = hours === 0 ? "hace menos de 1 hora" : `hace ${hours} horas`;
      const enriched = item as EnrichedFeedItem;
      const full = enriched.fullText;
      // A capped article must be flagged, or the writer copies the cut instead
      // of closing the story (a published note once ended mid-word).
      const partial =
        full && enriched.fullTextComplete === false
          ? "\n   AVISO: el material anterior viene recortado por longitud. Cierra la nota con un parrafo final propio; NUNCA termines a media frase."
          : "";
      return [
        `${index + 1}. [${item.domain} · ${age}] ${item.title}`,
        full
          ? `   Nota original:\n${full.slice(0, ARTICLE_TEXT_LIMIT)}${partial}`
          : item.summary
            ? `   Resumen: ${item.summary.slice(0, 400)}`
            : "",
      ]
        .filter(Boolean)
        .join("\n");
    }),
  ].join("\n");

  return [
    `Fecha de la edicion: ${dateInCostaRica()}. Franja: ${SLOT_LABELS[slot]}.`,
    `Sección: ${definition.label}. Enfoque editorial: ${definition.tagline}`,
    geo,
    sectionNote,
    executiveBrief,
    material,
    `Selecciona los ${count} hechos mas relevantes del material disponible y redacta una nota por cada uno.`,
    "Prioriza los hechos mas recientes y de mayor impacto para la audiencia costarricense.",
    "Si el material no alcanza para esa cantidad, entrega menos notas. Nunca agregues hechos que no esten en la lista.",
    "Cada nota cubre un hecho distinto del material y no duplica el contenido de las otras.",
    "Para cada nota, recorre su material de principio a fin y escribe un parrafo por cada parrafo del original, en el mismo orden, conservando todos sus datos y sus citas textuales.",
    "La nota debe quedar de la misma extension que el material del que parte: si el material es largo, la nota es larga. No la acortes ni la resumas.",
    "Cambia solo el fraseo para que el texto sea propio; no cambies el enfoque, el orden ni el alcance de la nota original.",
    "El medio de origen se refiere a si mismo dentro de su nota (por ejemplo 'una grabacion a la que UNIVERSIDAD tuvo acceso' o 'CRHoy consulto'). NUNCA copies el nombre del medio ni escribas como si PatriaCR hubiera hecho esas gestiones: conserva el hecho y atribuyelo en tercera persona, por ejemplo 'una grabacion a la que tuvo acceso el medio que revelo el caso'.",
    "LENGUAJE LLANO: la nota la tiene que entender cualquier persona sin estudios en la materia. La primera vez que uses un termino juridico, medico, financiero o tecnico, explicalo ahi mismo con una aposicion breve. Ejemplos: 'pidio el sobreseimiento definitivo, es decir, el cierre del caso sin llegar a juicio'; 'quedo en prision preventiva, una medida temporal mientras se investiga'; 'presentaron una querella, la acusacion que hace directamente el ofendido'. No elimines el termino tecnico: conservalo y aclara que significa. Si el titular incluye el termino, la explicacion va en el primer parrafo. Evita el lenguaje de expediente ('de conformidad con lo dispuesto', 'la causa sub judice'): escribe como se habla.",
    "Termina siempre la nota con una frase y un parrafo completos. Si el material se corta a media frase, cierras tu nota con el ultimo hecho completo que si tengas y nunca reproduces el corte.",
    "SUBTITULOS: si la nota pasa de seis parrafos, divides la lectura con subtitulos cortos escritos entre asteriscos en una linea aparte, por ejemplo *Que dice el informe* o *Las reacciones*. Maximo cuatro palabras, sin punto final, y siempre describiendo lo que viene despues: nunca uses un subtitulo generico como *Contexto* o *Detalles*. Si la nota es corta no lleva subtitulos. Tambien puedes marcar entre asteriscos una cifra o un nombre decisivo dentro de un parrafo, pero con moderacion: si todo esta resaltado, nada resalta.",
    "No incluyas ningun enlace ni nombre de dominio dentro del cuerpo ni en la bajada. La atribucion va solo en sourceName.",
    "En sourceName escribe el dominio del medio del item que usaste, exactamente como aparece en el material.",
    "La calificación sugerida refleja la relevancia editorial: 5 solo para hechos de gran impacto nacional o mundial.",
    avoid,
  ]
    .filter(Boolean)
    .join("\n");
};

const parseDrafts = (raw: string): DraftPayload[] => {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const parsed = JSON.parse(cleaned) as { articles?: DraftPayload[] };
  if (!parsed.articles || !Array.isArray(parsed.articles)) return [];
  return parsed.articles;
};

const clampRating = (value: unknown): number => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 3;
  return Math.min(5, Math.max(1, Math.round(numeric)));
};

/**
 * Rating actually stored for a draft. The two-hourly executive round is meant
 * to lead the front page, so its stories are floored at the front-page rating
 * even when the model is modest about their relevance.
 */
const ratingForSlot = (
  value: unknown,
  slot: NewsroomSlot,
  sourceName?: string | null
): number => {
  const rating = clampRating(value);
  const floored =
    slot === "executive" ? Math.max(rating, EXECUTIVE_SLOT_RATING) : rating;
  // The source preset is applied last so it also overrides the executive floor: a
  // preset outlet must not reach the front page on the writer's word alone. The
  // editor can still raise it afterwards from the panel.
  return applyInitialSourceRating(floored, sourceName);
};

/** Domains that must never be promoted inside the body copy. */
const LINKY_PATTERNS: RegExp[] = [
  // Markdown links / images -> keep the label, drop the target.
  /!?\[([^\]]*)\]\((?:[^)]*)\)/g,
  // Bare URLs.
  /\bhttps?:\/\/\S+/gi,
  /\bwww\.[^\s)]+/gi,
];

/**
 * Strips every outbound reference from generated body copy so PatriaCR never
 * links out to the outlet that reported the facts. Also removes any trailing
 * "Fuente: ..." line the model may have appended, because the credit is
 * rendered from the dedicated `sourceName` field instead.
 *
 * Photo credits from the source are removed too. Now that the writer follows the
 * original closely, captions like "(Foto: Kattia Alvarado)" travel into our body
 * copy, where they credit a photographer whose picture we are not publishing.
 */
export const sanitizeBody = (raw: string): string => {
  let text = raw ?? "";

  // Inline photo/video credits inherited from the source article.
  text = text.replace(
    /[(\[]\s*(?:foto|fotos|fotograf[ií]a|imagen|im[aá]genes|video|v[ií]deo|cr[eé]dito)s?\s*[:.]?[^)\]]{0,120}[)\]]/gi,
    ""
  );

  // Markdown links first, preserving the visible label.
  text = text.replace(LINKY_PATTERNS[0], (_match, label: string) =>
    typeof label === "string" ? label : ""
  );
  text = text.replace(LINKY_PATTERNS[1], "");
  text = text.replace(LINKY_PATTERNS[2], "");

  // Bare domains such as "investing.com" or "crhoy.com".
  text = text.replace(
    /\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.(?:com|net|org|cr|lat|io|co|es|info|news)(?:\.[a-z]{2})?\b/gi,
    ""
  );

  // Any leftover credit lines the model added on its own.
  text = text
    .split("\n")
    .filter(line => {
      const bare = line
        .replace(/[*_>#\s]/g, "")
        .toLowerCase();
      if (!bare) return true;
      return !(
        bare.startsWith("fuente:") ||
        bare.startsWith("fuentes:") ||
        bare.startsWith("foto:") ||
        bare.startsWith("fotos:") ||
        bare.startsWith("fotografia:") ||
        bare.startsWith("imagen:") ||
        bare.startsWith("credito:") ||
        bare.startsWith("creditofoto:") ||
        bare.startsWith("leanotaoriginal") ||
        bare.startsWith("lealanotaoriginal") ||
        bare.startsWith("coninformacionde:")
      );
    })
    .join("\n");

  text = text
    .replace(/[ \t]+([.,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Last step, so the asterisks the editor typed survive every cleanup above and
  // reach the page as real headings instead of literal characters.
  return normalizeSubheadings(text);
};

/**
 * Asks gpt-5.4-mini to rewrite `count` of the supplied real headlines.
 *
 * `items` is mandatory: it carries the only facts the model is allowed to use.
 * An empty list short-circuits without spending a model call, because there is
 * nothing recent to report.
 */
export async function generateDraftsForSection(
  section: SectionKey,
  slot: NewsroomSlot,
  count: number,
  recentTitles: string[] = [],
  items: FeedItem[] = []
): Promise<DraftPayload[]> {
  if (items.length === 0) return [];

  const result = await invokeNewsroomLLM({
    model: NEWSROOM_MODEL,
    messages: [
      { role: "system", content: buildSystemPrompt() },
      {
        role: "user",
        content: buildUserPrompt(section, slot, count, recentTitles, items),
      },
    ],
    responseFormat: { type: "json_schema", json_schema: DRAFT_SCHEMA as never },
    maxTokens: 16000,
  });

  const content = result.choices?.[0]?.message?.content;
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content
            .map(part => (part.type === "text" ? part.text : ""))
            .join("\n")
        : "";

  if (!text.trim()) return [];
  try {
    return parseDrafts(text);
  } catch (error) {
    console.error(`[newsroom] Failed to parse drafts for ${section}:`, error);
    return [];
  }
}

/** Cover image plus, when it is a real photograph, its provenance. */
export type CoverImage = {
  url: string;
  /** "free-photo" for a real licensed photograph, "generated" for artwork. */
  provenance: "free-photo" | "generated";
  credit?: string;
  license?: string;
  sourcePage?: string;
};

/**
 * Phrases a writer uses when the story should be illustrated by a place, a
 * document or an object rather than a face.
 *
 * The note about the INA investments asked for "a government office desk with
 * stacked legal files… no people" and was published with a minister's portrait,
 * because the portrait path ran first and ignored the request. When the draft is
 * this explicit, it decides.
 */
const NO_PEOPLE_PATTERNS = [
  /\bno people\b/i,
  /\bwithout people\b/i,
  /\bno persons?\b/i,
  /\bno faces?\b/i,
  /\bno portraits?\b/i,
  /\bno identifiable (?:people|persons|faces|individuals)\b/i,
  /\bnobody (?:in|visible)\b/i,
  /\bempty (?:room|office|street|scene|hall|chamber)\b/i,
  /\bsin personas\b/i,
  /\bsin rostros\b/i,
];

/** True when the draft's image prompt explicitly rules out showing people. */
export const promptExcludesPeople = (prompt: string | undefined): boolean =>
  !!prompt && NO_PEOPLE_PATTERNS.some(pattern => pattern.test(prompt));

/**
 * Detects a body that stops mid-sentence.
 *
 * A published note once ended in "…Hacienda no brindó aut" because the material
 * handed to the writer had been cut mid-word and the writer reproduced the cut.
 * The material bug is fixed, but an unfinished story is serious enough on a news
 * front page that it also gets its own gate: a truncated draft is held for
 * review instead of published unattended.
 */
export const bodyLooksTruncated = (body: string): boolean => {
  const text = (body ?? "").trim();
  if (!text) return true;

  // Markdown emphasis and list markers are not sentence endings.
  const tail = text.replace(/[*_>`\]\)"'”’\s]+$/g, "");
  if (!tail) return true;

  // A finished paragraph ends in terminal punctuation. Abbreviations such as
  // "EE. UU." also end in a period, which is fine: we only reject the absence.
  if (/[.!?…:]$/.test(tail)) return false;

  return true;
};

/**
 * Resolves the cover image for a draft.
 *
 * Order matters and is an editorial rule, not an optimisation: when the story is
 * about real people we first look for a freely licensed photograph of them on
 * Wikipedia/Wikimedia Commons. Only if none exists do we fall back to generated
 * artwork, and that artwork illustrates the *context* of the story with no
 * identifiable faces. We never synthesise a face for a named person, because a
 * plausible-looking invented face attached to a real name is a fabrication.
 *
 * Two guards were added after real mistakes reached the front page:
 *   - The portrait search now receives the story's own text, so a namesake
 *     cannot be published as the newsmaker (an American "Fernando Cruz" was
 *     published for a story about magistrate Fernando Cruz Castro).
 *   - When the draft's own `imagePrompt` explicitly asks for a scene without
 *     people, that instruction wins over the portrait path. The writer knows
 *     when a story is about a decision or a document rather than a face.
 */
export async function renderCoverImage(
  draft: Pick<DraftPayload, "imagePrompt" | "title" | "people"> & {
    /** Body of the note, used to confirm the identity of a named person. */
    body?: string;
    description?: string;
  },
  section: SectionKey
): Promise<CoverImage | undefined> {
  const definition = SECTIONS[section];

  // 1. Real, freely licensed photograph of the people involved — unless the
  // draft itself asked for a scene with nobody in it.
  const storyText = [draft.title, draft.description, draft.body]
    .filter(Boolean)
    .join(" ");

  if (!promptExcludesPeople(draft.imagePrompt)) {
    for (const name of (draft.people ?? []).slice(0, 3)) {
      const photo = await findFreePhoto(name, { storyText });
      if (photo) {
        console.log(
          `[newsroom] Portada: foto libre de ${photo.subject} (${photo.license}).`
        );
        return {
          url: photo.url,
          provenance: "free-photo",
          credit: photo.credit,
          license: photo.license,
          sourcePage: photo.descriptionUrl,
        };
      }
    }
  }

  // 2. Generated context artwork, explicitly faceless.
  const scenery =
    definition.scope === "costa-rica"
      ? "Costa Rican setting with authentic Central American architecture, vegetation and light."
      : "International setting appropriate to the story.";

  const quality =
    "Editorial photojournalism style, natural lighting, realistic depth of field, documentary framing, 16:9 composition. Absolutely no text, no captions, no watermarks, no logos, no readable signage. Critically: no identifiable people, no faces, no portraits, no close-ups of human features — show only places, objects, environments, or distant anonymous silhouettes seen from behind.";

  const attempts = [
    [draft.imagePrompt, scenery, quality].filter(Boolean).join(" "),
    // Fallback: a safe, generic illustration for the section's subject matter.
    [
      `A tasteful editorial establishing photograph of an empty scene illustrating a ${definition.label} news story, with no people in frame.`,
      scenery,
      quality,
    ].join(" "),
  ];

  for (let index = 0; index < attempts.length; index += 1) {
    const prompt = attempts[index];
    try {
      const { url } = await generateImage({ prompt });
      if (url) return { url, provenance: "generated" };
    } catch (error) {
      console.error(
        `[newsroom] Image generation attempt ${index + 1} failed:`,
        error instanceof Error ? error.message : error
      );
    }
  }

  return undefined;
}

export type SectionRunResult = {
  section: SectionKey;
  created: number;
  /** Drafts that cleared verification and went live immediately. */
  published?: number;
  /** Drafts held back for human review because verification failed. */
  held?: number;
  /** Set when the section was skipped because no fresh material existed. */
  skipped?: string;
  error?: string;
};

/**
 * Generates and stores drafts for a single section.
 *
 * When `autoPublish` is on (the default), every draft goes through an
 * independent fact-check pass before being stored. Drafts that clear the check
 * are saved as `published` and appear on the site right away; drafts that fail
 * are saved as `pending` with the verifier's note, so a human decides. When
 * `autoPublish` is off, the previous behaviour applies and everything waits in
 * the review queue.
 */
export async function runNewsroomForSection(
  section: SectionKey,
  slot: NewsroomSlot,
  perSection: number,
  recentTitles: string[] = [],
  withImages = true,
  autoPublish = true,
  freshnessHours = DEFAULT_FRESHNESS_HOURS,
  /**
   * Outlets whose stories always wait for an editor. Passed in rather than read
   * here so a whole run shares one snapshot of the setting.
   */
  reviewSources = DEFAULT_REVIEW_SOURCES
): Promise<SectionRunResult> {
  try {
    // Real headlines first. Without fresh material nothing is written at all,
    // which is the guarantee that the site never publishes stale news.
    const items = await collectFreshItems(section, freshnessHours);
    if (items.length === 0) {
      return {
        section,
        created: 0,
        published: 0,
        held: 0,
        skipped: "Sin noticias frescas en las fuentes para esta seccion.",
      };
    }

    // The writer is asked to follow the original story paragraph by paragraph,
    // so it needs the article itself and not just the feed's 400-character
    // summary. Reading is best-effort: items whose page cannot be fetched keep
    // their summary and still get written.
    const material = await enrichItemsWithFullText(
      items,
      Math.min(items.length, MATERIAL_READ_LIMIT)
    );

    // Paywalled pages leak just enough text to look like an article. Forbes gave
    // up a photo caption and the round produced a note titled "Imagen:
    // componentes de Nvidia en una feria tecnologica (contexto)" whose body was
    // that caption, credit line included. Items that were read but yielded almost
    // nothing are dropped; items that were never read keep their summary, which
    // is a legitimate (if thinner) basis for a note.
    const usable = material.filter(item => {
      const enriched = item as EnrichedFeedItem;
      return enriched.fullText === undefined || hasUsableMaterial(item);
    });
    if (usable.length === 0) {
      return {
        section,
        created: 0,
        published: 0,
        held: 0,
        skipped:
          "Las fuentes de esta seccion no entregaron texto suficiente para redactar.",
      };
    }

    const drafts = await generateDraftsForSection(
      section,
      slot,
      perSection,
      recentTitles,
      usable
    );
    if (drafts.length === 0) {
      // In the executive round an empty result is the intended outcome when no
      // real, verifiable story exists in its four lanes — not a failure.
      if (slot === "executive") {
        return { section, created: 0, published: 0, held: 0 };
      }
      return { section, created: 0, error: "El modelo no devolvio notas" };
    }

    let created = 0;
    let published = 0;
    let held = 0;
    for (const draft of drafts.slice(0, perSection)) {
      if (!draft.title?.trim() || !draft.body?.trim()) continue;

      // A caption is not a headline. When a page is paywalled the only readable
      // text can be the photo credit block, and the round once produced a note
      // headlined "Imagen: componentes de Nvidia en una feria tecnologica
      // (contexto)". Cheap to check, and the failure it prevents is visible on
      // the front page.
      if (isCaptionLikeTitle(draft.title)) {
        console.error(
          `[newsroom] ${section}: "${draft.title.slice(0, 60)}" parece un pie de foto, no un titular; descartada.`
        );
        continue;
      }

      // Every draft must point at a real ingested item. A draft citing nothing
      // (or an index outside the list) was written from the model's memory,
      // which is exactly what this round exists to stop.
      const citedIndex = Number(draft.sourceIndex);
      const origin =
        Number.isFinite(citedIndex) &&
        citedIndex >= 1 &&
        citedIndex <= items.length
          ? items[citedIndex - 1]
          : undefined;
      if (!origin) {
        console.error(
          `[newsroom] ${section}: "${draft.title.slice(0, 60)}" no cito un item real; descartada.`
        );
        continue;
      }

      // An item without a usable link cannot be checked by a reader, so the
      // draft is dropped rather than stored without provenance.
      const originUrl = (origin.link ?? "").trim();
      if (!originUrl) {
        console.error(
          `[newsroom] ${section}: "${draft.title.slice(0, 60)}" cito un item sin enlace; descartada.`
        );
        continue;
      }

      // Attribution comes from the ingested item, so the outlet's self-references
      // must be rewritten before the body is stored: the writer is told not to
      // copy them, but the instruction alone is not a guarantee.
      const sourceDomain = normalizeSourceName(origin.domain);
      // The source's own AI disclosure goes too. Some outlets — digital506.com is
      // the one the editor pointed at — append "esta nota fue redactada con
      // inteligencia artificial" to their stories, and since the writer now
      // follows the original paragraph by paragraph, that sentence travelled into
      // our pages, where it reads as PatriaCR's own disclosure. The notice belongs
      // once in the footer, not on individual notes.
      const cleanBody = stripAiDisclosure(
        stripOutletVoice(sanitizeBody(draft.body), sourceDomain)
      );
      if (!cleanBody) continue;
      const cleanTitle = draft.title.trim().slice(0, 290);
      const cleanDescription = stripAiDisclosure(
        stripOutletVoice(sanitizeBody(draft.description ?? ""), sourceDomain)
      ).slice(0, 800);

      // Readability pass: the finished note is read the way a reader would read
      // it, and technical terms left unexplained are explained in place. Runs
      // after the cleanup steps so the reviewer sees the text that would publish.
      const review = shouldRunAutomaticReadability(autoPublish, withImages)
        ? await reviewReadability({
            title: cleanTitle,
            description: cleanDescription,
            body: cleanBody,
          })
        : {
            clear: true,
            jargon: [],
            rewritten: null,
            note: "La nota queda pendiente de revisión editorial antes de publicarse.",
          };
      const title = review.rewritten?.title.trim().slice(0, 290) ?? cleanTitle;
      const description =
        review.rewritten?.description.slice(0, 800) ?? cleanDescription;
      const body = review.rewritten?.body ?? cleanBody;
      if (!review.clear) {
        console.log(
          `[newsroom] ${section}: claridad -> ${review.note} (${review.jargon.length} terminos)`
        );
      }
      // Attribution comes from the ingested item, never from the model, which
      // used to invent plausible-looking domains it had never actually read.
      const sourceName = normalizeSourceName(origin.domain) || null;

      // Verification gate. Only runs when publishing unattended; in review mode
      // the human is the gate and the extra model call would be wasted.
      let verdict: FactCheckVerdict | null = null;
      if (autoPublish) {
        verdict = await verifyDraft({
          title,
          description,
          body,
          section: SECTIONS[section].label,
          sourceName,
          sourceUrl: originUrl,
          sourcePublishedAt: origin.publishedAt,
          freshnessHours,
        });
      }

      const goLive = autoPublish && verdict?.verified === true;
      // An unfinished story never goes live unattended, whatever the verifier
      // thought of its facts: a body cut mid-sentence is a defect a reader sees
      // immediately.
      const truncated = bodyLooksTruncated(body);
      if (truncated && goLive) {
        console.error(
          `[newsroom] ${section}: "${title.slice(0, 60)}" quedo cortada a media frase; retenida para revision.`
        );
      }
      // Source-level gate, independent of the verifier: the editor decided that
      // stories from certain outlets — nacion.com and crhoy.com — are approved by
      // hand. These are the newsrooms most likely to be quoted back at us, so a
      // bad automatic publication costs the most there. A clean verdict does not
      // override it.
      const needsApproval = requiresApproval(
        sourceName,
        reviewSources
      );
      if (needsApproval && goLive) {
        console.info(
          `[newsroom] ${section}: "${title.slice(0, 60)}" viene de ${sourceName} y requiere aprobacion; queda en revision.`
        );
      }
      // Cover first, because whether one exists decides publishability below.
      const cover = withImages
        ? await renderCoverImage({ ...draft, body, description }, section)
        : undefined;
      // A note with no photograph never goes live on its own. The editor asked to
      // attach the image by hand, so publishing an unillustrated note would defeat
      // the request rather than honour it.
      const publishable =
        goLive && !truncated && !needsApproval && Boolean(cover);

      if (!cover) {
        console.info(
          `[newsroom] ${section}: "${title.slice(0, 60)}" queda sin portada; el editor sube la imagen.`
        );
      }
      const slug = await buildUniqueSlug(title);
      // Save first, then create storage keys that include the real note id. The
      // public status is promoted only after the three WebP derivatives exist.
      const insertedId = await insertArticle({
        slug,
        title,
        description,
        body,
        imageUrl: cover?.url,
        imagePrompt: draft.imagePrompt,
        imageSource: cover?.provenance ?? null,
        imageCredit: cover?.credit ?? null,
        imageLicense: cover?.license ?? null,
        imageSourceUrl: cover?.sourcePage ?? null,
        section,
        rating: ratingForSlot(draft.suggestedRating, slot, sourceName),
        status: "pending",
        publishedAt: null,
        factChecked: publishable,
        factCheckScore: verdict ? verdict.confidence : null,
        factCheckNote:
          [
            truncated
              ? "La nota quedo cortada a media frase; requiere revision y cierre manual."
              : "",
            needsApproval ? approvalReason(sourceName) : "",
            cover ? "" : "Falta la imagen: subala antes de publicar.",
            verdict?.reason ?? "",
            verdict && verdict.problems.length > 0
              ? `Observaciones: ${verdict.problems.join(" | ")}`
              : "",
            review.clear ? "" : review.note,
          ]
            .filter(Boolean)
            .join(" ") || null,
        origin: "auto",
        author: "Redacción PatriaCR",
        sourceName,
        sourceUrl: originUrl,
        sourcePublishedAt: new Date(origin.publishedAt),
        tags: Array.isArray(draft.tags) ? draft.tags.join(",").slice(0, 290) : null,
      });
      let variantsReady = false;
      if (insertedId && cover?.url) {
        try {
          const { createArticleImageVariantsFromUrl } = await import("./imageVariants");
          const variants = await createArticleImageVariantsFromUrl(cover.url, insertedId);
          await updateArticle(insertedId, variants);
          variantsReady = true;
        } catch (error) {
          console.warn(
            "[Image variants] No se pudo optimizar portada de newsroom",
            insertedId,
            error
          );
        }
      }
      const publishedNow = Boolean(publishable && variantsReady && insertedId);
      if (publishedNow && insertedId) {
        await updateArticle(insertedId, {
          status: "published",
          publishedAt: new Date(),
        });
      }
      if (autoPublish) {
        if (publishedNow) published += 1;
        else held += 1;
      }
      created += 1;
    }

    return { section, created, published, held };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[newsroom] Section ${section} failed:`, message);
    return { section, created: 0, error: message };
  }
}

/**
 * Runs the newsroom across the requested sections. Sections are processed
 * sequentially to stay within the serverless request budget; callers can pass a
 * subset to split work across several invocations.
 */
export async function runNewsroom(options: {
  slot: NewsroomSlot;
  sections?: SectionKey[];
  perSection?: number;
  withImages?: boolean;
  /** Overrides the stored `autoPublish` preference (used by manual runs). */
  autoPublish?: boolean;
  /** Overrides the stored freshness window, in hours. */
  freshnessHours?: number;
}): Promise<{
  results: SectionRunResult[];
  created: number;
  published: number;
  held: number;
  /** Sections that produced nothing because no recent material existed. */
  skipped: number;
}> {
  const config = await getConfigMap();
  const configuredPerSection = Number(config.automationPerSection ?? 3);
  const perSection =
    options.perSection ??
    (Number.isFinite(configuredPerSection) && configuredPerSection > 0
      ? configuredPerSection
      : 3);
  const autoPublish =
    options.autoPublish ??
    (config[CONFIG_KEYS.autoPublish] ?? "true") === "true";
  // Illustration follows the stored preference unless a manual run overrides it.
  const withImages =
    options.withImages ??
    (config[CONFIG_KEYS.imageGenerationEnabled] ?? "false") === "true";
  const configuredFreshness = Number(
    config[CONFIG_KEYS.newsFreshnessHours] ?? DEFAULT_FRESHNESS_HOURS
  );
  const freshnessHours =
    options.freshnessHours ??
    (Number.isFinite(configuredFreshness) && configuredFreshness > 0
      ? configuredFreshness
      : DEFAULT_FRESHNESS_HOURS);
  const sections = options.sections ?? [...SECTION_KEYS];
  const recent = await listRecentTitles(10);
  // One snapshot for the whole run, so a setting changed mid-run cannot make two
  // sections of the same round behave differently.
  const reviewSources =
    config[CONFIG_KEYS.reviewSources] ?? DEFAULT_REVIEW_SOURCES;

  const results: SectionRunResult[] = [];
  for (const section of sections) {
    const result = await runNewsroomForSection(
      section,
      options.slot,
      perSection,
      recent[section] ?? [],
      withImages,
      autoPublish,
      freshnessHours,
      reviewSources
    );
    results.push(result);
  }

  return {
    results,
    created: results.reduce((sum, item) => sum + item.created, 0),
    published: results.reduce((sum, item) => sum + (item.published ?? 0), 0),
    held: results.reduce((sum, item) => sum + (item.held ?? 0), 0),
    // Sections that wrote nothing because no source item was recent enough.
    // Surfaced so an editor can tell "no fresh news" apart from a failure.
    skipped: results.filter(item => item.skipped).length,
  };
}
