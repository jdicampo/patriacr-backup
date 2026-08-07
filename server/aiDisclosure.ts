/**
 * Removes "this was written with AI" statements from body copy.
 *
 * Some Costa Rican outlets append a disclosure to their own stories — the editor
 * pointed at digital506.com in particular — and since the writer now follows the
 * original paragraph by paragraph, that sentence travelled into our pages. On a
 * PatriaCR note it reads as *our* disclosure, which is not where the editor wants
 * it: a single line of fine print in the footer covers the whole publication, and
 * no individual note carries the label.
 *
 * The sentence is deleted rather than rewritten, because unlike an outlet
 * self-reference it carries no fact worth keeping: it is a notice about how the
 * text was produced, not part of the news.
 *
 * Care is taken not to touch stories that are *about* artificial intelligence.
 * The technology section writes about AI constantly, and a blunt search for
 * "inteligencia artificial" would gut those notes. Only sentences that claim
 * authorship of the very text the reader is reading are removed.
 */

/**
 * Verbs of authorship, in the shapes a disclosure actually uses. Kept explicit:
 * a story that merely *mentions* AI never matches, because the match requires
 * this text claiming to have been produced by it.
 */
const AUTHORSHIP = [
  "redactad[oa]s?",
  "escrit[oa]s?",
  "generad[oa]s?",
  "cread[oa]s?",
  "elaborad[oa]s?",
  "producid[oa]s?",
  "traducid[oa]s?",
  "resumid[oa]s?",
  "editad[oa]s?",
  "adaptad[oa]s?",
  "revisad[oa]s?",
  "asistid[oa]s?",
  "apoyad[oa]s?",
].join("|");

/** How the tool gets named. Accents optional: stored copy varies. */
const AI_NAME =
  "(?:inteligencia\\s+artificial|IA|I\\.A\\.|A\\.?I\\.?|chat\\s?gpt|gpt-?[0-9]*|gemini|copilot|claude|herramientas?\\s+de\\s+(?:inteligencia\\s+artificial|IA))";

/** Subjects a disclosure uses for the text itself. */
const THIS_TEXT =
  "(?:est[ae]\\s+(?:nota|noticia|art[ií]culo|texto|publicaci[oó]n|informaci[oó]n|contenido|resumen|traducci[oó]n)|el\\s+(?:art[ií]culo|texto|contenido|resumen)|la\\s+(?:nota|noticia|publicaci[oó]n|traducci[oó]n))";

/**
 * Whole sentences that are nothing but a disclosure. Matched with the sentence
 * boundaries so the deletion does not leave a dangling fragment.
 */
const SENTENCE_PATTERNS: RegExp[] = [
  // "Esta nota fue redactada con apoyo de inteligencia artificial."
  new RegExp(
    `${THIS_TEXT}\\s+(?:fue|ha\\s+sido|es|est[aá])\\s+(?:${AUTHORSHIP})[^.!?]*?${AI_NAME}[^.!?]*[.!?]`,
    "gi"
  ),
  // "Redactado con inteligencia artificial y revisado por un editor."
  new RegExp(
    `(?:^|(?<=[.!?]\\s)|(?<=\\n))(?:${AUTHORSHIP})\\s+(?:con|por|mediante|usando|utilizando|a\\s+partir\\s+de)\\s+(?:el\\s+|la\\s+|apoyo\\s+de\\s+|ayuda\\s+de\\s+|asistencia\\s+de\\s+|uso\\s+de\\s+|herramientas?\\s+de\\s+)?${AI_NAME}[^.!?]*[.!?]`,
    "gi"
  ),
  // "Contenido generado con IA." / "Nota creada por IA."
  new RegExp(
    `(?:^|(?<=[.!?]\\s)|(?<=\\n))(?:contenido|texto|nota|noticia|art[ií]culo|resumen|traducci[oó]n|publicaci[oó]n)\\s+(?:${AUTHORSHIP})\\s+(?:con|por|mediante|usando|utilizando)\\s+(?:el\\s+|la\\s+|apoyo\\s+de\\s+|ayuda\\s+de\\s+|asistencia\\s+de\\s+|uso\\s+de\\s+|herramientas?\\s+de\\s+)?${AI_NAME}[^.!?]*[.!?]`,
    "gi"
  ),
  // "Con información de X y apoyo de inteligencia artificial."
  new RegExp(
    `(?:^|(?<=[.!?]\\s)|(?<=\\n))(?:con|mediante)\\s+(?:el\\s+)?(?:apoyo|ayuda|asistencia|uso|colaboraci[oó]n)\\s+de\\s+(?:la\\s+|herramientas?\\s+de\\s+)?${AI_NAME}[^.!?]*[.!?]`,
    "gi"
  ),
];

/**
 * Standalone lines that are a disclosure and nothing else, such as a label after
 * the last paragraph. Matched line by line because they often lack final
 * punctuation, which the sentence patterns above require.
 */
const isDisclosureLine = (line: string): boolean => {
  const bare = line.replace(/[*_>#|\-\s]+/g, " ").trim();
  if (!bare) return false;
  // A real paragraph is longer than any disclosure label; the length guard keeps
  // a genuine paragraph about AI from being dropped on a keyword alone.
  if (bare.length > 190) return false;
  const hasAi = new RegExp(AI_NAME, "i").test(bare);
  if (!hasAi) return false;
  return new RegExp(
    `^(?:nota|aviso|advertencia|disclaimer|transparencia)?\\s*[:.-]?\\s*(?:${THIS_TEXT}\\s+)?(?:fue|ha\\s+sido|es)?\\s*(?:${AUTHORSHIP})\\b`,
    "i"
  ).test(bare);
};

/**
 * Strips AI-authorship disclosures from a body, leaving the reporting intact.
 *
 * Safe to run on any text: a story about artificial intelligence passes through
 * untouched, because nothing in it claims to have written itself.
 */
export const stripAiDisclosure = (body: string): string => {
  let text = body ?? "";
  if (!text) return text;
  if (!new RegExp(AI_NAME, "i").test(text)) return text;

  for (const pattern of SENTENCE_PATTERNS) {
    text = text.replace(pattern, "");
  }

  text = text
    .split("\n")
    .filter(line => !isDisclosureLine(line))
    .join("\n");

  return text
    // Tidy the seams the deletion leaves behind.
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([.,;:])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^[ \t]+/gm, "")
    .trim();
};

/** True when a text still claims to have been produced by AI. */
export const declaresAiAuthorship = (body: string): boolean =>
  stripAiDisclosure(body) !== (body ?? "").trim() ||
  SENTENCE_PATTERNS.some(pattern => {
    pattern.lastIndex = 0;
    return pattern.test(body ?? "");
  });
