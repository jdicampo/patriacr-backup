/**
 * Readability gate: every finished note is read before it goes live, and rewritten
 * when an ordinary reader would not understand it.
 *
 * Why this exists: the owner asked why a story said "sobreseimiento" five times,
 * headline included, without ever explaining it. Instructing the writer to use
 * plain language helps but guarantees nothing, because it is following a source
 * written by and for specialists. So a second pass reads the finished note the way
 * a reader would.
 *
 * Two steps on purpose. Asking one question — "is this understandable?" — produced
 * wildly inconsistent answers: the same note was rewritten on one run and declared
 * clear on the next. Listing the terms an ordinary reader would not know is a
 * concrete task with a checkable answer, so the pass first builds that inventory
 * and only rewrites when the inventory is non-empty, term by term.
 *
 * The rewrite may only add short in-line explanations and untangle sentences. It
 * must never touch facts, names, figures or quotes: that is enforced by comparing
 * the figures in both versions before accepting the result.
 */
import { invokeNewsroomLLM } from "./newsroomLlm";
import { stripNeedlessExplanations } from "./needlessExplanations";

/** Cheap model: this is a language pass, not research. */
export const REVIEW_MODEL = "gpt-5.4-mini";

export type ReadabilityReview = {
  /** True when the note was already understandable and needs no rewrite. */
  clear: boolean;
  /** Terms found unexplained. Empty when the note passed. */
  jargon: string[];
  /** Rewritten title/description/body. Null when `clear` is true. */
  rewritten: { title: string; description: string; body: string } | null;
  /** Short Spanish note for the audit trail in the dashboard. */
  note: string;
};

/** Step 1: inventory of terms an ordinary reader would not understand. */
const JARGON_SCHEMA = {
  name: "jargon_inventory",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["terminos"],
    properties: {
      terminos: {
        type: "array",
        description:
          "Terminos tecnicos que aparecen en la nota SIN una explicacion cercana. Vacio si todos estan explicados.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["termino", "explicacion_breve"],
          properties: {
            termino: {
              type: "string",
              description: "El termino tal como aparece en la nota",
            },
            explicacion_breve: {
              type: "string",
              description:
                "Explicacion de 4 a 14 palabras, en lenguaje comun, para insertar entre comas",
            },
          },
        },
      },
    },
  },
} as const;

/** Step 2: the rewrite that inserts those explanations. */
const REWRITE_SCHEMA = {
  name: "plain_language_rewrite",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["titulo", "bajada", "cuerpo"],
    properties: {
      titulo: { type: "string", description: "Titular, SIN definiciones" },
      bajada: { type: "string", description: "Bajada final" },
      cuerpo: { type: "string", description: "Cuerpo final completo" },
    },
  },
} as const;

export const buildJargonSystem = (): string =>
  [
    "Sos el editor de mesa de PatriaCR, un diario costarricense.",
    "Tu tarea es un inventario corto y exigente: los terminos de la nota que hay que explicar porque el lector se queda perdido sin ellos.",
    "LA PRUEBA que aplicas a cada candidato: pensa en una persona que lee el periodico todos los dias, sin estudios en la materia. Si esa persona PODRIA explicar el termino con sus propias palabras, aunque sea de forma imprecisa, NO va en la lista. Solo entra lo que esa persona no podria explicar.",
    "Ejemplos que SI entran: sobreseimiento, prevaricato, voto salvado, medida cautelar, deficit primario, legitimacion de capitales, siglas tecnicas poco conocidas.",
    "Ejemplos que NO entran, porque cualquier lector los explicaria sin problema: penal, deuda, credito, bonos, expediente, operativo, cortes, podio, sencillo, escolta, evacuacion, quebradas, centro de datos, tiempos extra, Mundial Sub-20.",
    "Tampoco entran: nombres de personas; instituciones conocidas (OIJ, CCSS, Recope, Poder Judicial); nombres de juzgados, fiscalias o carceles; numeros de expediente o de ley; nombres de operativos policiales; ni terminos que la nota YA explica cerca.",
    "Ademas, el termino se juzga EN SU CONTEXTO: en una nota deportiva 'penal' no se explica; en una nota de espectaculos 'sencillo' no se explica.",
    "MAXIMO 4 terminos. Si dudas de un termino, dejalo fuera: explicar de mas suena condescendiente y molesta al lector.",
    "Para cada termino escribis una explicacion de 4 a 14 palabras en lenguaje comun que sea una frase gramatical completa, lista para encajar dentro de la oracion: incluis el articulo cuando corresponde ('el cierre del caso sin llegar a juicio', no 'cierre del caso'). Nunca escribis la explicacion como entrada de diccionario.",
    "La explicacion NO puede contener otra palabra dificil. Prohibido usar terminos como 'pasible', 'susceptible', 'ad quem', 'nulidad', 'diligencia procesal' para explicar algo: si la explicacion necesita explicacion, no sirve. Usa las palabras que usaria una persona contando la noticia en voz alta.",
    "Si todos los terminos tecnicos ya estan explicados, devolves la lista vacia.",
    "Respondes solo con el JSON del esquema.",
  ].join("\n");

export const buildRewriteSystem = (
  terms: { termino: string; explicacion_breve: string }[]
): string =>
  [
    "Sos el editor de mesa de PatriaCR. Vas a insertar explicaciones en una nota ya redactada.",
    "Terminos que debes explicar la PRIMERA vez que aparecen en el cuerpo, usando la explicacion indicada:",
    ...terms.map(t => `- ${t.termino}: ${t.explicacion_breve}`),
    "",
    "COMO: aposicion breve entre comas, dentro de la frase, sin parentesis y sin tono de diccionario. Ejemplo: 'pidio el sobreseimiento definitivo, es decir, el cierre del caso sin llegar a juicio, para la mujer'.",
    "La explicacion tiene que encajar gramaticalmente en la oracion y quedar pegada al TERMINO, no a un nombre propio. Si el termino es un adjetivo aplicado a una persona ('el extraditable Gilbert Bell'), NO intercales la definicion despues del nombre: reformula la frase, por ejemplo 'Gilbert Bell Fernandez, a quien Estados Unidos pide en extradicion'. Lee en voz alta la frase resultante: si suena a definicion de diccionario, reescribila.",
    "Solo la primera aparicion de cada termino se explica; las siguientes quedan igual.",
    "EL TITULAR NO LLEVA EXPLICACIONES: prohibido intercalar 'es decir' o una definicion entre comas en el titular. Devolve el titular tal como lo recibiste, salvo que puedas expresarlo con palabras mas comunes SIN alargarlo.",
    "Ademas podes partir oraciones de mas de 45 palabras y reemplazar lenguaje de expediente por lenguaje comun.",
    "PROHIBIDO: agregar, quitar o cambiar hechos, cifras, fechas, nombres, cargos o citas textuales; acortar la nota; eliminar parrafos; reordenar la nota.",
    "Los subtitulos del cuerpo (las lineas que empiezan con ##) y las marcas de negrita se devuelven EXACTAMENTE como llegaron: no los borres, no los conviertas en parrafo y no agregues subtitulos nuevos.",
    "Respondes solo con el JSON del esquema.",
  ].join("\n");

export const buildReviewUser = (draft: {
  title: string;
  description: string;
  body: string;
}): string =>
  [
    "TITULAR:",
    draft.title,
    "",
    "BAJADA:",
    draft.description,
    "",
    "CUERPO:",
    draft.body,
  ].join("\n");

const textOf = (result: Awaited<ReturnType<typeof invokeNewsroomLLM>>): string => {
  const content = result.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map(part => (part.type === "text" ? part.text : "")).join("\n");
  }
  return "";
};

const parseJson = (raw: string): Record<string, unknown> =>
  JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim()
  ) as Record<string, unknown>;

/**
 * Every number in a text, normalised. Used to prove the rewrite did not touch
 * figures: a readability pass that turns "1.250 litros" into "1.200 litros" is not
 * a readability pass, it is a factual error.
 */
export const numbersIn = (text: string): string[] =>
  (text.match(/\d[\d.,]*/g) ?? []).map(value =>
    value.replace(/[.,]$/, "").replace(/[.,]/g, "")
  );

/**
 * True when `rewritten` keeps every figure present in `original`. Extra numbers
 * are allowed (an explanation may cite a year), missing ones are not.
 */
export const keepsFigures = (original: string, rewritten: string): boolean => {
  const after = new Set(numbersIn(rewritten));
  return numbersIn(original).every(value => after.has(value));
};

/** Body must not shrink: the reviewer explains, it does not summarise. */
export const MIN_LENGTH_RATIO = 0.9;

/**
 * Words the sweep explained needlessly ("deuda, el dinero prestado que hay que
 * devolver con intereses"). Any reader of a daily paper can explain these, so they
 * are filtered out of the inventory before the rewrite step regardless of what the
 * model decides.
 */
const NEVER_EXPLAIN = new Set([
  "penal",
  "penales",
  "tanda de penales",
  "deuda",
  "deudas",
  "credito",
  "crédito",
  "creditos",
  "créditos",
  "bonos",
  "titulos",
  "títulos",
  "expediente",
  "expedientes",
  "operativo",
  "operativos",
  "cortes",
  "podio",
  "sencillo",
  "escolta",
  "escoltas",
  "operadores",
  "evacuacion",
  "evacuación",
  "quebradas",
  "caudales",
  "centro de datos",
  "tiempos extra",
  "sub-20",
  "mundial sub-20",
  "cajetilla",
  "sesion",
  "sesión",
  "cota",
  "nexos",
  "comisiones",
  "infraestructura",
  "operador",
  "silicio",
  "judicatura",
]);

/** Drops from the inventory the terms no reader needs explained. */
export const filterCommonWords = <T extends { termino: string }>(terms: T[]): T[] =>
  terms.filter(entry => !NEVER_EXPLAIN.has(entry.termino.trim().toLowerCase()));

/** True when a headline carries an inline definition, which is never acceptable. */
export const headlineHasDefinition = (
  candidate: string,
  original: string
): boolean =>
  /,\s*(?:es decir|o sea|esto es)\b/i.test(candidate) ||
  candidate.length > original.length * 1.35;

/**
 * Detects an explanation wedged between a term and the proper noun it qualifies:
 *
 *   "hija de un hombre extraditable, persona que puede ser entregada a otro
 *    país por la justicia, Gilbert Bell Fernández"
 *
 * The reader reaches the name eleven words after the term. Telling the model to
 * reformulate instead works most of the time but not always, so the pattern is
 * rejected mechanically: a comma-delimited clause of 3+ words followed directly by
 * a capitalised name. Common sentence openers are excluded, since "…, Costa Rica
 * firmó" is a legitimate construction.
 */
export const hasDanglingApposition = (body: string): boolean => {
  return new RegExp(APPOSITION_SOURCE, "u").test(body);
};

/**
 * Shared pattern for the wedged-clause defect.
 *
 * Unicode property escapes are required, not cosmetic: JavaScript's `\w` excludes
 * accented letters, so a clause containing "país" or "Fernández" silently failed to
 * match and the defect slipped through twice.
 */
const APPOSITION_SOURCE =
  ",\\s+(?:es\\s+decir,?\\s+|o\\s+sea,?\\s+|esto\\s+es,?\\s+)?" +
  "(?:persona|sujeto|individuo|figura|documento|medida|proceso|acci[oó]n|delito|situaci[oó]n|" +
  "la\\s+persona|el\\s+sujeto|que|quien|el\\s+cual|la\\s+cual|lo\\s+que)" +
  "\\s+(?:[\\p{L}\\d]+\\s+){1,13}[\\p{L}\\d]+(,\\s+\\p{Lu}[\\p{Ll}]+\\s+\\p{Lu})";

/**
 * Removes a dangling apposition already stored in a note.
 *
 * The guard above stops new ones, but text written before it existed keeps the
 * defect, and a further review pass just carries it along. Deleting the wedged
 * clause restores the readable sentence — "hija de un hombre extraditable, Gilbert
 * Bell Fernández" — without inventing anything.
 */
export const unwedgeAppositions = (body: string): string =>
  body.replace(new RegExp(APPOSITION_SOURCE, "gu"), "$1");

/**
 * Reads a finished note and returns either a pass or a clearer version.
 *
 * Never throws: if the model fails or returns something unusable, the original
 * note is returned untouched with `clear: true`. Blocking publication over a
 * language pass would be worse than publishing the note as written.
 */
export async function reviewReadability(draft: {
  title: string;
  description: string;
  body: string;
}): Promise<ReadabilityReview> {
  // Undo defects left by earlier passes before reviewing, so the reviewer never
  // sees — and therefore never preserves — a sentence the guard would reject.
  const source = {
    title: draft.title,
    description: draft.description,
    body: unwedgeAppositions(draft.body),
  };
  const repaired = source.body !== draft.body;

  const pass = (note: string): ReadabilityReview => ({
    clear: !repaired,
    jargon: [],
    rewritten: repaired
      ? { title: source.title, description: source.description, body: source.body }
      : null,
    note,
  });

  try {
    // --- Step 1: inventory ---
    const inventory = await invokeNewsroomLLM({
      model: REVIEW_MODEL,
      messages: [
        { role: "system", content: buildJargonSystem() },
        { role: "user", content: buildReviewUser(source) },
      ],
      responseFormat: { type: "json_schema", json_schema: JARGON_SCHEMA as never },
      maxTokens: 4000,
    });

    const listed = parseJson(textOf(inventory)).terminos;
    const terms = Array.isArray(listed)
      ? listed
          .map(entry => entry as { termino?: unknown; explicacion_breve?: unknown })
          .map(entry => ({
            termino: String(entry.termino ?? "").trim(),
            explicacion_breve: String(entry.explicacion_breve ?? "").trim(),
          }))
          .filter(entry => entry.termino && entry.explicacion_breve)
      : [];

    const needed = filterCommonWords(terms);
    if (needed.length === 0) {
      return pass("Nota clara: sin terminos tecnicos sin explicar.");
    }

    // --- Step 2: rewrite ---
    const rewrite = await invokeNewsroomLLM({
      model: REVIEW_MODEL,
      messages: [
        { role: "system", content: buildRewriteSystem(needed) },
        { role: "user", content: buildReviewUser(source) },
      ],
      responseFormat: { type: "json_schema", json_schema: REWRITE_SCHEMA as never },
      maxTokens: 16000,
    });

    const parsed = parseJson(textOf(rewrite));
    const title = String(parsed.titulo ?? "").trim();
    const description = String(parsed.bajada ?? "").trim();
    // Belt and braces: the inventory filters everyday words, but a model can still
    // sneak one past, so the deterministic pass runs on the rewritten text too.
    const body = stripNeedlessExplanations(String(parsed.cuerpo ?? "").trim());
    const jargon = needed.map(t => t.termino);

    if (!title || !description || !body) {
      return pass("La revision de claridad no devolvio textos completos.");
    }
    if (!keepsFigures(source.body, body)) {
      return pass("La revision de claridad altero cifras y se descarto.");
    }
    if (body.length < source.body.length * MIN_LENGTH_RATIO) {
      return pass("La revision de claridad acorto la nota y se descarto.");
    }
    if (hasDanglingApposition(body)) {
      return pass(
        "La revision de claridad dejo una explicacion pegada antes de un nombre propio y se descarto."
      );
    }

    return {
      clear: false,
      jargon,
      rewritten: {
        // A headline carrying a definition is worse than the jargon it explains.
        title: headlineHasDefinition(title, source.title) ? source.title : title,
        description,
        body,
      },
      note: `Se explicaron terminos: ${jargon.slice(0, 6).join(", ")}.`,
    };
  } catch (error) {
    console.warn("[readability] revision fallida:", error);
    return pass("La revision de claridad no pudo ejecutarse.");
  }
}
