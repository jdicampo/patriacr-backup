import {
  SECTIONS,
  SECTION_KEYS,
  type SectionKey,
} from "../shared/sections";
import { generateImage } from "./_core/imageGeneration";
import { invokeLLM } from "./_core/llm";
import {
  buildUniqueSlug,
  getConfigMap,
  insertArticle,
  listRecentTitles,
} from "./newsroomDb";

/** The model is fixed by product requirement — do not substitute. */
export const NEWSROOM_MODEL = "gpt-5-mini";

export type NewsroomSlot = "morning" | "midday" | "night" | "manual";

export const SLOT_LABELS: Record<NewsroomSlot, string> = {
  morning: "Edicion de la mañana",
  midday: "Edicion de mediodia",
  night: "Edicion de la noche",
  manual: "Corrida manual",
};

type DraftPayload = {
  title: string;
  description: string;
  body: string;
  tags: string[];
  imagePrompt: string;
  suggestedRating: number;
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
        minItems: 1,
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
                "Cuerpo de la nota en markdown, 4 a 6 parrafos, con contexto y datos verificables.",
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

  return [
    `Fecha de la edicion: ${dateInCostaRica()}. Franja: ${SLOT_LABELS[slot]}.`,
    `Sección: ${definition.label}. Enfoque editorial: ${definition.tagline}`,
    geo,
    `Redacta ${count} notas distintas y relevantes para esta franja horaria.`,
    "Cada nota debe ser autonoma, con un angulo propio y sin duplicar el contenido de las otras.",
    "El cuerpo debe incluir contexto, antecedentes y las implicaciones para la audiencia.",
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

/** Builds the editorial illustration for a draft; failures are non-fatal. */
export async function renderCoverImage(
  draft: DraftPayload,
  section: SectionKey
): Promise<string | undefined> {
  const definition = SECTIONS[section];
  const scenery =
    definition.scope === "costa-rica"
      ? "Costa Rican setting with authentic Central American architecture, vegetation and light."
      : "International setting appropriate to the story.";

  const prompt = [
    draft.imagePrompt,
    scenery,
    "Editorial photojournalism style, natural lighting, realistic depth of field, documentary framing, 16:9 composition.",
    "Absolutely no text, no captions, no watermarks, no logos, no readable signage, no distorted faces.",
  ].join(" ");

  try {
    const { url } = await generateImage({ prompt });
    return url;
  } catch (error) {
    console.error("[newsroom] Image generation failed:", error);
    return undefined;
  }
}

export type SectionRunResult = {
  section: SectionKey;
  created: number;
  error?: string;
};

/**
 * Generates and stores drafts for a single section. Drafts land as `pending`
 * so an editor approves them from the dashboard before they go public.
 */
export async function runNewsroomForSection(
  section: SectionKey,
  slot: NewsroomSlot,
  perSection: number,
  recentTitles: string[] = [],
  withImages = true
): Promise<SectionRunResult> {
  try {
    const drafts = await generateDraftsForSection(
      section,
      slot,
      perSection,
      recentTitles
    );
    if (drafts.length === 0) {
      return { section, created: 0, error: "El modelo no devolvio notas" };
    }

    let created = 0;
    for (const draft of drafts.slice(0, perSection)) {
      if (!draft.title?.trim() || !draft.body?.trim()) continue;
      const imageUrl = withImages
        ? await renderCoverImage(draft, section)
        : undefined;
      const slug = await buildUniqueSlug(draft.title);
      await insertArticle({
        slug,
        title: draft.title.trim().slice(0, 290),
        description: draft.description?.trim().slice(0, 800) ?? "",
        body: draft.body,
        imageUrl,
        imagePrompt: draft.imagePrompt,
        section,
        rating: clampRating(draft.suggestedRating),
        status: "pending",
        origin: "auto",
        author: "Redacción PatriaCR",
        tags: Array.isArray(draft.tags) ? draft.tags.join(",").slice(0, 290) : null,
      });
      created += 1;
    }

    return { section, created };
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
}): Promise<{ results: SectionRunResult[]; created: number }> {
  const config = await getConfigMap();
  const configuredPerSection = Number(config.automationPerSection ?? 3);
  const perSection =
    options.perSection ??
    (Number.isFinite(configuredPerSection) && configuredPerSection > 0
      ? configuredPerSection
      : 3);
  const sections = options.sections ?? [...SECTION_KEYS];
  const recent = await listRecentTitles(10);

  const results: SectionRunResult[] = [];
  for (const section of sections) {
    const result = await runNewsroomForSection(
      section,
      options.slot,
      perSection,
      recent[section] ?? [],
      options.withImages ?? true
    );
    results.push(result);
  }

  return {
    results,
    created: results.reduce((sum, item) => sum + item.created, 0),
  };
}
