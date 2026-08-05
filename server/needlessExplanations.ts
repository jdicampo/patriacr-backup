/**
 * Strips explanations of everyday words.
 *
 * The readability reviewer used to explain words no reader needs explained:
 * "el penal, el tiro desde un punto frente al arco", "deuda, el dinero prestado que
 * hay que devolver con intereses". The inventory now filters those terms out, but a
 * model can still slip one through, so this deterministic pass runs on every
 * reviewed note: no model call, just the exact shape the rewriter produces — the
 * common word, a comma, an article-led clause, and a closing comma.
 */

/** Everyday words whose inserted explanation must be stripped. */
const WORDS = [
  "penal",
  "penales",
  "deuda",
  "credito",
  "crédito",
  "bonos",
  "titulos",
  "títulos",
  "expediente",
  "operativo",
  "cortes",
  "podio",
  "sencillo",
  "escolta",
  "operadores",
  "operador",
  "evacuacion",
  "evacuación",
  "quebradas",
  "caudales",
  "centro de datos",
  "tiempos extra",
  "Sub-20",
  "cajetilla",
  "sesion",
  "sesión",
  "cota",
  "nexos",
  "comisiones",
  "infraestructura",
  "silicio",
  "judicatura",
];

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Strips "<word>, <es decir,> <clause>," leaving "<word>,". The clause must start
 * with an article or relative pronoun, which is how the rewriter phrases its
 * appositions, so ordinary commas around a word are left alone.
 */
export const stripNeedlessExplanations = (body: string): string => {
  let text = body;
  for (const word of WORDS) {
    // The term may carry a short complement before the comma ("centro de datos
    // **de Anthropic**, el edificio con…"), so a few words are allowed in between.
    const pattern = new RegExp(
      `(\\b${escape(word)}(?:\\s+(?:de|del|de\\s+la)\\s+[\\p{L}\\d]+){0,2})\\s*,\\s*(?:es decir,?\\s*|o sea,?\\s*)?` +
        `(?:el|la|los|las|un|una|que|donde|cuando)\\s+(?:[\\p{L}\\d]+[\\s,]+){1,16}?[\\p{L}\\d]+\\s*,`,
      "giu"
    );
    text = text.replace(pattern, "$1,");
  }
  return text.replace(/\s+,/g, ",").replace(/,{2,}/g, ",");
};
