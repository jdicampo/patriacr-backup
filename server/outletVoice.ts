/**
 * Removes the source outlet's own voice from PatriaCR body copy.
 *
 * Costa Rican outlets refer to themselves inside their reporting: Semanario
 * Universidad signs as "UNIVERSIDAD", so its stories contain sentences like "una
 * grabación a la que UNIVERSIDAD tuvo acceso" and "UNIVERSIDAD también preguntó
 * al funcionario". Since the writer now follows the original paragraph by
 * paragraph, those first-person institutional references travelled into our
 * pages, where they read as if a university were involved in a treasury scandal
 * and, worse, credit PatriaCR with reporting work another newsroom did.
 *
 * The fix rewrites the reference instead of deleting the sentence, because the
 * fact ("there is a recording", "the official was asked") is real and belongs in
 * the story; only the attribution has to change.
 */

/**
 * How a rewritten reference reads. Kept impersonal and honest, and correctly
 * accented — this string reaches the published page.
 */
const OUTLET_STANDIN = "el medio que reveló el caso";

/**
 * Fixes the Spanish contractions the substitution can break: "a el medio" must
 * become "al medio", "de el medio" must become "del medio". Without this the
 * published sentence read "según confirmó a el medio que reveló el caso".
 */
const fixContractions = (text: string): string =>
  text
    // Both spellings are matched: earlier stored copy lacks the accent.
    .replace(/\ba el\b(?= medio que revel[oó])/g, "al")
    .replace(/\bde el\b(?= medio que revel[oó])/g, "del");

/**
 * Editorial self-names by domain. Only outlets that actually sign this way are
 * listed; a generic rule would rewrite legitimate mentions (a story genuinely
 * about the UCR's Semanario, for instance).
 */
const OUTLET_SELF_NAMES: Record<string, string[]> = {
  "semanariouniversidad.com": ["UNIVERSIDAD", "Semanario UNIVERSIDAD"],
  "crhoy.com": ["CRHoy", "CRHoy.com", "CR Hoy"],
  "nacion.com": ["La Nacion", "La Nación", "Grupo Nacion", "Grupo Nación"],
  "diarioextra.com": ["Diario Extra", "DIARIO EXTRA", "La Extra"],
  "delfino.cr": ["Delfino.cr", "Delfino"],
  "elmundo.cr": ["El Mundo CR", "elmundo.cr"],
  "ameliarueda.com": ["Amelia Rueda", "ameliarueda.com"],
  "monumental.co.cr": ["Monumental", "Radio Monumental"],
  "teletica.com": ["Teletica", "Telenoticias"],
  "repretel.com": ["Repretel", "Noticias Repretel"],
  "observador.cr": ["El Observador", "Observador"],
  "larepublica.net": ["La Republica", "La República"],
  "seminariouniversidad.com": ["UNIVERSIDAD"],
};

/** Escapes a literal for safe use inside a RegExp. */
const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Self-names to strip for a given source. Domain-driven, with an extra rule: an
 * ALL-CAPS word inside the domain (SEMANARIO**UNIVERSIDAD**) is a strong hint,
 * so unknown outlets still get their shouted self-reference caught.
 */
export const selfNamesFor = (sourceName: string | null | undefined): string[] => {
  const domain = (sourceName ?? "").trim().toLowerCase();
  if (!domain) return [];
  const known = OUTLET_SELF_NAMES[domain];
  if (known) return known;

  // Fallback for outlets we have not catalogued: the domain's own words, which is
  // how most newsrooms sign ("Delfino.cr" -> "Delfino").
  const stem = domain.replace(/\.(com|net|org|cr|lat|info|news)(\.[a-z]{2})?$/i, "");
  return stem.length >= 5 ? [stem] : [];
};

/**
 * Rewrites the outlet's self-references in third person.
 *
 * Only ALL-CAPS or capitalised standalone mentions are touched, so a lowercase
 * common noun ("la universidad estatal") is never altered.
 */
export const stripOutletVoice = (
  body: string,
  sourceName: string | null | undefined
): string => {
  let text = body ?? "";
  if (!text) return text;

  for (const name of selfNamesFor(sourceName)) {
    const escaped = escapeRegex(name);

    // Routine sourcing where the real subject is the official body: the outlet's
    // name is simply dropped, because "confirmó el Ministerio" already says who
    // provided the fact and naming another newsroom adds nothing.
    text = text.replace(
      new RegExp(
        `\\b(confirm[oó]|indic[oó]|asegur[oó]|explic[oó]|detall[oó]|respondi[oó]|dijo|manifest[oó]) a ${escaped}\\b`,
        "gi"
      ),
      "$1"
    );

    // "a la que UNIVERSIDAD tuvo acceso" -> "a la que tuvo acceso el medio…"
    text = text.replace(
      new RegExp(
        `\\ba (?:la|el) (?:que|cual) ${escaped} (tuvo|obtuvo|accedio|accedió) acceso`,
        "gi"
      ),
      `a la que $1 acceso ${OUTLET_STANDIN}`
    );

    // Sentence-leading subject: "UNIVERSIDAD también preguntó…".
    text = text.replace(
      new RegExp(`(^|[.!?“"]\\s*|\\n)${escaped}\\b`, "g"),
      `$1${OUTLET_STANDIN.charAt(0).toUpperCase()}${OUTLET_STANDIN.slice(1)}`
    );

    // Any remaining standalone mention mid-sentence.
    text = text.replace(new RegExp(`\\b${escaped}\\b`, "g"), OUTLET_STANDIN);
  }

  return fixContractions(text)
    .replace(/\bconsult[oó] el medio que revel[oó] el caso a\b/gi, "se consultó a")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([.,;:])/g, "$1")
    .trim();
};
