/**
 * Real, free-license photography for the people a story is about.
 *
 * Why this exists: the newsroom used to hand every headline to an image model,
 * which happily invented a face for any named person. A synthetic portrait
 * presented as news photography is a fabrication, so named people now get a
 * genuine freely-licensed photograph or no face at all.
 *
 * The resolution order is fixed:
 *   1. A real free-license photograph of the named person (Wikimedia Commons).
 *   2. A faceless contextual illustration generated for the story.
 *
 * Wikipedia/Wikimedia is used because its page images are curated, the license
 * is machine readable, and the API needs no key.
 *
 * Name matching alone is not enough, and getting this wrong is a correction on
 * the front page: a story about magistrate Fernando Cruz Castro was published
 * with a photograph of an American namesake, because the article was about a
 * real person whose title matched the search exactly. A candidate is now only
 * accepted when its biography also lines up with the story's own context
 * (country, role, subject matter), and several candidates are considered instead
 * of blindly taking the first search hit.
 */

const WIKI_ENDPOINTS = [
  "https://es.wikipedia.org/w/api.php",
  "https://en.wikipedia.org/w/api.php",
];

/** Licenses we are willing to republish with attribution. */
const ACCEPTED_LICENSES = [
  "cc0",
  "cc-zero",
  "pd",
  "public domain",
  "cc-by",
  "cc by",
  "cc-by-sa",
  "cc by-sa",
  "attribution",
];

export type FreePhoto = {
  url: string;
  /** Person the photograph portrays, as matched on the wiki. */
  subject: string;
  /** Short license id, e.g. "CC BY-SA 4.0". */
  license: string;
  /** Human-readable credit line to render under the photo. */
  credit: string;
  /** Page the file came from, for manual verification. */
  descriptionUrl: string;
};

/**
 * Words that tie a biography to the story at hand. The caller passes the note's
 * own text; overlap with the wiki lead is what turns a name match into an
 * identification.
 */
export type PhotoContext = {
  /** Headline plus body excerpt of the story being illustrated. */
  storyText: string;
};

/** How many search results are examined per wiki before giving up. */
const CANDIDATE_LIMIT = 5;

const isAcceptedLicense = (license: string | undefined): boolean => {
  if (!license) return false;
  const value = license.toLowerCase();
  if (value.includes("non-free") || value.includes("fair use")) return false;
  return ACCEPTED_LICENSES.some(accepted => value.includes(accepted));
};

const fetchJson = async (url: string, timeoutMs = 8000): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "user-agent":
          "PatriaCR/1.0 (https://patriacr.com; newsroom image attribution)",
        accept: "application/json",
      },
    });
    if (!response.ok) return undefined;
    return await response.json();
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Looks for a republishable photograph of `name` that the story can be shown to
 * be about.
 *
 * `context` is mandatory: without the story's own words there is no way to tell
 * the Costa Rican magistrate from his American namesake, and publishing the
 * wrong face is worse than publishing no face. When no candidate can be
 * positively tied to the story, the function returns `undefined` and the caller
 * falls back to faceless context artwork.
 */
export async function findFreePhoto(
  name: string,
  context: PhotoContext
): Promise<FreePhoto | undefined> {
  const query = name.trim();
  if (query.length < 4) return undefined;

  const storyTerms = contextTerms(context.storyText);
  // No usable context means no way to verify identity, so no portrait at all.
  if (storyTerms.size === 0) return undefined;

  for (const endpoint of WIKI_ENDPOINTS) {
    const searchUrl =
      `${endpoint}?action=query&format=json&formatversion=2&prop=pageimages` +
      `&piprop=original&generator=search&gsrsearch=${encodeURIComponent(query)}` +
      `&gsrlimit=${CANDIDATE_LIMIT}`;
    const search = await fetchJson(searchUrl);
    const pages = search?.query?.pages;
    if (!Array.isArray(pages) || pages.length === 0) continue;

    for (const page of pages as any[]) {
      const original: string | undefined = page?.original?.source;
      if (!original) continue;

      // Confirm the matched article is actually about the person we searched for.
      const title: string = page?.title ?? "";
      if (!looksLikeSamePerson(query, title)) continue;

      // And confirm the article describes a *human being*, not a place, club or
      // institution whose name merely looks like a person's. Without this check
      // "Arabia Saudita" or "San Rafael de Alajuela" would be published as if the
      // photo portrayed a newsmaker.
      const lead = await fetchLead(endpoint, title);
      if (!lead || !leadDescribesAHuman(lead)) continue;

      // The decisive test: this biography must visibly belong to the same world
      // as the story. A namesake baseball player shares the name but not the
      // country, the institution or the subject matter.
      // The name itself is excluded from the evidence: a namesake shares it by
      // definition, so the match has to come from somewhere else.
      if (!leadMatchesStory(lead, storyTerms, `${query} ${title}`)) continue;

      const photo = await resolveFileLicense(original, title);
      if (photo) return photo;
    }
  }

  return undefined;
}

/**
 * Reads the license metadata of a wiki lead image and builds the credit line.
 * Returns `undefined` for anything we may not republish.
 */
async function resolveFileLicense(
  original: string,
  title: string
): Promise<FreePhoto | undefined> {
  // pageimages appends analytics query params; strip them before using the name.
  const fileName = original.split("?")[0].split("/").pop();
  if (!fileName) return undefined;

  const infoUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2` +
    `&prop=imageinfo&iiprop=url|extmetadata&titles=${encodeURIComponent(`File:${decodeURIComponent(fileName)}`)}`;
  const info = await fetchJson(infoUrl);
  const infoPages = info?.query?.pages;
  if (!Array.isArray(infoPages) || infoPages.length === 0) return undefined;

  const infoPage: any = infoPages[0];
  const imageInfo = infoPage?.imageinfo?.[0];
  const meta = imageInfo?.extmetadata ?? {};
  const license: string | undefined =
    meta.LicenseShortName?.value ?? meta.License?.value;

  if (!isAcceptedLicense(license)) return undefined;

  const author = stripHtml(meta.Artist?.value) || "Wikimedia Commons";

  return {
    url: imageInfo?.url ?? original.split("?")[0],
    subject: title,
    license: license ?? "",
    credit: `Foto: ${author} / Wikimedia Commons (${license})`,
    descriptionUrl:
      imageInfo?.descriptionurl ??
      `https://commons.wikimedia.org/wiki/File:${fileName}`,
  };
}

const stripHtml = (value: string | undefined): string =>
  value ? value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim() : "";

/** Lead-paragraph patterns that rule a subject out as a person. */
const NOT_HUMAN_LEAD =
  new RegExp(
    [
      // Spanish: "X es una serie…", "X es un país…"
      "\\bes (?:un|una) (?:pa[íi]s|naci[óo]n|ciudad|cant[óo]n|distrito|provincia|municipio|localidad|isla|r[íi]o|volc[áa]n|playa|parque|empresa|compa[ñn][íi]a|corporaci[óo]n|marca|aerol[íi]nea|banco|instituci[óo]n|club|equipo|selecci[óo]n|partido pol[íi]tico|organizaci[óo]n|ministerio|estadio|aeropuerto|universidad|hospital|pel[íi]cula|serie|programa|temporada|videojuego|[áa]lbum|canci[óo]n|plataforma|aplicaci[óo]n|servicio|producto|modelo|novela|libro|peri[óo]dico|diario|revista|canal|cadena|agencia|fundaci[óo]n|federaci[óo]n|torneo|competici[óo]n|premio)\\b",
      // English: "X is an American medical drama television series…" — up to five
      // adjectives may sit between the verb and the head noun, so match the noun
      // anywhere in the opening clause instead of right after "is a".
      "\\bis (?:a|an)\\b[^.]{0,80}?\\b(?:country|city|town|district|province|company|corporation|brand|airline|bank|organization|organisation|institution|football club|club|team|stadium|airport|university|hospital|river|island|volcano|beach|park|film|movie|television series|tv series|series|season|programme|program|video game|album|song|platform|application|app|service|product|model|novel|book|newspaper|magazine|channel|network|agency|foundation|federation|tournament|competition|award)\\b",
    ].join("|")
  );

/** Lead-paragraph patterns that confirm the subject is a person. */
const HUMAN_LEAD =
  /\b(nacid[oa]|naci[óo] el|es un pol[íi]tico|es una pol[íi]tica|es un futbolista|es una futbolista|es un abogad|es una abogad|es un economista|es una economista|es un periodista|es una periodista|es un actor|es una actriz|es un cantante|es una cantante|es un empresari|es una empresari|es un m[ée]dic|es un militar|es un escritor|es una escritora|es un jugador|es una jugadora|es un entrenador|es un arquitect|es una arquitect|es un ingenier|es una ingenier|es un diplom[áa]tic|es un juez|es una jueza|es un magistrad|es un dirigente|es una dirigente|is a politician|is a footballer|is a lawyer|is a journalist|is an actor|is an actress|is a singer|is a businessman|is a businesswoman|is a writer|is a player|is an architect|is an engineer|born \d{4})\b/;

/**
 * Spanish biographies routinely open with "(Place, 14 de junio de 1946)" or
 * "(Place, 1977)" instead of the word "nacido", so a birth date inside the
 * opening parenthesis is itself proof of a biography.
 */
const BIRTH_IN_PARENS =
  /\((?:[^()]{0,120}?)(?:\d{1,2}\s+de\s+[a-záéíóú]+\s+de\s+)?\d{4}\s*[-–)]/i;

/**
 * Reads the wiki article's lead paragraph and decides whether it is a biography.
 *
 * A real biography opens with a birth year or an occupation; a country or a
 * district opens with geography. Anything we cannot positively confirm as a
 * person is rejected, so the story falls back to faceless context artwork.
 */
export async function fetchLead(
  endpoint: string,
  title: string
): Promise<string | undefined> {
  const url =
    `${endpoint}?action=query&format=json&formatversion=2&prop=extracts` +
    `&exintro=1&explaintext=1&titles=${encodeURIComponent(title)}`;
  const data = await fetchJson(url);
  const pages = data?.query?.pages;
  if (!Array.isArray(pages) || pages.length === 0) return undefined;
  const extract: string = (pages[0] as any)?.extract ?? "";
  return extract || undefined;
}

/**
 * Decides whether a wiki lead paragraph is a biography.
 *
 * A real biography opens with a birth year or an occupation; a country or a
 * district opens with geography. Anything we cannot positively confirm as a
 * person is rejected, so the story falls back to faceless context artwork.
 */
export function leadDescribesAHuman(extract: string): boolean {
  if (!extract) return false;

  const lead = extract.slice(0, 500).toLowerCase();
  if (NOT_HUMAN_LEAD.test(lead)) return false;
  if (HUMAN_LEAD.test(lead)) return true;
  // Fallback: a birth date in the opening parenthesis, which in Spanish
  // biographies replaces the word "nacido" ("(San José, 13 de agosto de 1977)").
  // Restricted to the very first parenthesis of the lead so that a founding year
  // deeper in a company's description cannot pass as a birth date.
  const firstParen = extract.match(/\(([^()]{1,140})\)/);
  return firstParen ? BIRTH_IN_PARENS.test(`(${firstParen[1]})`) : false;
}

/** Words too common to identify anybody, so they never count as evidence. */
const STOPWORDS = new Set([
  "para","que","con","por","los","las","del","una","uno","como","este","esta",
  "esto","sus","fue","son","han","hay","muy","mas","pero","sin","sobre","tras",
  "entre","desde","hasta","tambien","segun","donde","cuando","porque","aunque",
  "the","and","for","with","from","that","this","was","were","has","have","been",
  "not","but","its","their","after","before","about","which","where","when",
  "dijo","aseguro","indico","senalo","ano","anos","dia","dias","mes","meses",
  "noticia","nota","informacion","persona","personas","caso","casos","parte",
]);

/** Normalised, de-accented significant words of a text. */
const significantWords = (text: string): string[] =>
  (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(word => word.length >= 4 && !STOPWORDS.has(word));

/** Vocabulary of the story, used to identify the right namesake. */
export const contextTerms = (storyText: string): Set<string> =>
  new Set(significantWords(storyText));

/**
 * How many story words a biography must echo to count as the same world.
 *
 * Two is deliberately low but not one: "Costa Rica" alone is enough to separate
 * a Costa Rican magistrate from an American baseball player, while a single
 * incidental word — a shared month, a common verb — is not evidence.
 */
export const MIN_CONTEXT_HITS = 2;

/**
 * Confirms a biography belongs to the same story world: same country, same
 * institution, same field. This is what the earlier version lacked, and what let
 * an unrelated namesake onto the front page.
 *
 * `name` is excluded from the count on purpose: the person's own name appears in
 * both texts by construction, so counting it would let a Spanish sculptor called
 * Fernando Cruz pass as a Costa Rican magistrate on the strength of the two
 * words they share.
 */
export function leadMatchesStory(
  extract: string,
  storyTerms: Set<string>,
  name = ""
): boolean {
  const nameWords = new Set(significantWords(name));
  const hits = new Set(
    significantWords(extract).filter(
      word => storyTerms.has(word) && !nameWords.has(word)
    )
  );
  return hits.size >= MIN_CONTEXT_HITS;
}
/**
 * Guards against the search returning a loosely related article (a club, a
 * ministry, an unrelated topic). Either side may carry extra surnames — we may
 * search "Rodrigo Chaves" and match the article "Rodrigo Chaves Robles", or the
 * other way round — so a strict containment in one direction is wrong. Instead we
 * require that the shorter name be fully contained in the longer one, with at
 * least two words lining up (given name plus a surname).
 */
export function looksLikeSamePerson(query: string, title: string): boolean {
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(token => token.length > 2);

  const queryTokens = normalize(query);
  const titleTokens = normalize(title);
  if (titleTokens.length === 0 || queryTokens.length === 0) return false;

  const [shorter, longer] =
    titleTokens.length <= queryTokens.length
      ? [titleTokens, new Set(queryTokens)]
      : [queryTokens, new Set(titleTokens)];

  const overlap = shorter.filter(token => longer.has(token));
  return overlap.length === shorter.length && overlap.length >= 2;
}
