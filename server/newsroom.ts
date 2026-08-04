import {
  SECTIONS,
  SECTION_KEYS,
  CONFIG_KEYS,
  normalizeSourceName,
  type SectionKey,
} from "../shared/sections";
import { generateImage } from "./_core/imageGeneration";
import { invokeLLM } from "./_core/llm";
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
} from "./newsroomDb";

/** The model is fixed by product requirement — do not substitute. */
export const NEWSROOM_MODEL = "gpt-5-mini";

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
  /** Bare domain of the outlet that reported the underlying facts. */
  sourceName?: string;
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
            "sourceName",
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
                "Cuerpo de la nota en markdown, 4 a 6 parrafos, redactado con palabras propias. PROHIBIDO incluir enlaces, URLs, dominios, sintaxis markdown de enlace, o la linea de fuente: la atribucion va aparte en sourceName.",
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
                "Descripción en ingles para generar una fotografia editorial que ilustre la nota, sin texto ni logos.",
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

const buildSystemPrompt = () =>
  [
    "Eres el editor jefe de PatriaCR, un medio digital costarricense.",
    "Escribes notas periodisticas en español neutro de Costa Rica, con tono sobrio, verificable y sin sensacionalismo.",
    buildEditorialGuidelines(),
    "REGLA CRITICA DE ORIGINALIDAD: nunca copias ni parafraseas de cerca el texto de otro medio.",
    "Partes de los hechos conocidos y los reescribes por completo con estructura, orden y vocabulario propios de PatriaCR.",
    "Cambias el angulo de entrada, reorganizas la informacion y aportas contexto adicional para que la nota sea un texto nuevo.",
    "REGLA CRITICA DE ENLACES: el cuerpo de la nota NUNCA contiene enlaces, URLs, dominios ni sintaxis markdown de enlace.",
    "No escribes frases como 'lea la nota original', 'segun investing.com' ni ninguna mencion promocional de otro sitio dentro del cuerpo.",
    "La atribucion al medio de origen va exclusivamente en el campo sourceName y PatriaCR la muestra como un credito discreto al final.",
    "Nunca inventas declaraciones textuales atribuidas a personas reales ni cifras falsas presentadas como oficiales.",
    "Cuando un dato no esta confirmado lo indicas con formulas como 'según reportes preliminares' o 'de acuerdo con la información disponible'.",
    "No usas emojis, no usas primera persona y no escribes titulares en mayusculas sostenidas.",
  ].join(" ");

const buildUserPrompt = (
  section: SectionKey,
  slot: NewsroomSlot,
  count: number,
  recentTitles: string[]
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

  return [
    `Fecha de la edicion: ${dateInCostaRica()}. Franja: ${SLOT_LABELS[slot]}.`,
    `Sección: ${definition.label}. Enfoque editorial: ${definition.tagline}`,
    geo,
    sectionNote,
    executiveBrief,
    `Redacta ${count} notas distintas y relevantes para esta franja horaria.`,
    "Cada nota debe ser autonoma, con un angulo propio y sin duplicar el contenido de las otras.",
    "El cuerpo debe incluir contexto, antecedentes y las implicaciones para la audiencia.",
    "Redacta con voz propia de PatriaCR: no reproduzcas el fraseo de la fuente original, reescribe la informacion desde cero.",
    "No incluyas ningun enlace ni nombre de dominio dentro del cuerpo ni en la bajada. La atribucion va solo en sourceName.",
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
const ratingForSlot = (value: unknown, slot: NewsroomSlot): number => {
  const rating = clampRating(value);
  return slot === "executive" ? Math.max(rating, EXECUTIVE_SLOT_RATING) : rating;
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
 */
export const sanitizeBody = (raw: string): string => {
  let text = raw ?? "";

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
        bare.startsWith("leanotaoriginal") ||
        bare.startsWith("lealanotaoriginal") ||
        bare.startsWith("coninformacionde:")
      );
    })
    .join("\n");

  return text
    .replace(/[ \t]+([.,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

/** Asks gpt-5-mini for `count` drafts for one section. */
export async function generateDraftsForSection(
  section: SectionKey,
  slot: NewsroomSlot,
  count: number,
  recentTitles: string[] = []
): Promise<DraftPayload[]> {
  const result = await invokeLLM({
    model: NEWSROOM_MODEL,
    messages: [
      { role: "system", content: buildSystemPrompt() },
      {
        role: "user",
        content: buildUserPrompt(section, slot, count, recentTitles),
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

/**
 * Builds the editorial illustration for a draft. Retries once with a simpler,
 * section-level prompt when the first attempt fails, so transient rejections do
 * not leave the article without artwork.
 */
export async function renderCoverImage(
  draft: Pick<DraftPayload, "imagePrompt" | "title">,
  section: SectionKey
): Promise<string | undefined> {
  const definition = SECTIONS[section];
  const scenery =
    definition.scope === "costa-rica"
      ? "Costa Rican setting with authentic Central American architecture, vegetation and light."
      : "International setting appropriate to the story.";

  const quality =
    "Editorial photojournalism style, natural lighting, realistic depth of field, documentary framing, 16:9 composition. Absolutely no text, no captions, no watermarks, no logos, no readable signage, no distorted faces.";

  const attempts = [
    [draft.imagePrompt, scenery, quality].filter(Boolean).join(" "),
    // Fallback: a safe, generic illustration for the section's subject matter.
    [
      `A tasteful editorial establishing photograph illustrating a ${definition.label} news story.`,
      scenery,
      quality,
    ].join(" "),
  ];

  for (let index = 0; index < attempts.length; index += 1) {
    const prompt = attempts[index];
    try {
      const { url } = await generateImage({ prompt });
      if (url) return url;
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
  autoPublish = true
): Promise<SectionRunResult> {
  try {
    const drafts = await generateDraftsForSection(
      section,
      slot,
      perSection,
      recentTitles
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
      const body = sanitizeBody(draft.body);
      if (!body) continue;
      const title = draft.title.trim().slice(0, 290);
      const description = sanitizeBody(draft.description ?? "").slice(0, 800);
      const sourceName = normalizeSourceName(draft.sourceName) || null;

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
        });
      }

      const goLive = autoPublish && verdict?.verified === true;
      if (autoPublish) {
        if (goLive) published += 1;
        else held += 1;
      }

      const imageUrl = withImages
        ? await renderCoverImage(draft, section)
        : undefined;
      const slug = await buildUniqueSlug(title);
      await insertArticle({
        slug,
        title,
        description,
        body,
        imageUrl,
        imagePrompt: draft.imagePrompt,
        section,
        rating: ratingForSlot(draft.suggestedRating, slot),
        status: goLive ? "published" : "pending",
        publishedAt: goLive ? new Date() : null,
        factChecked: goLive,
        factCheckScore: verdict ? verdict.confidence : null,
        factCheckNote: verdict
          ? [
              verdict.reason,
              verdict.problems.length > 0
                ? `Observaciones: ${verdict.problems.join(" | ")}`
                : "",
            ]
              .filter(Boolean)
              .join(" ")
          : null,
        origin: "auto",
        author: "Redacción PatriaCR",
        sourceName,
        tags: Array.isArray(draft.tags) ? draft.tags.join(",").slice(0, 290) : null,
      });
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
}): Promise<{
  results: SectionRunResult[];
  created: number;
  published: number;
  held: number;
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
  const sections = options.sections ?? [...SECTION_KEYS];
  const recent = await listRecentTitles(10);

  const results: SectionRunResult[] = [];
  for (const section of sections) {
    const result = await runNewsroomForSection(
      section,
      options.slot,
      perSection,
      recent[section] ?? [],
      options.withImages ?? true,
      autoPublish
    );
    results.push(result);
  }

  return {
    results,
    created: results.reduce((sum, item) => sum + item.created, 0),
    published: results.reduce((sum, item) => sum + (item.published ?? 0), 0),
    held: results.reduce((sum, item) => sum + (item.held ?? 0), 0),
  };
}
