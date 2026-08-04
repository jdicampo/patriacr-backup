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
 * Looks up the lead image of the wiki article for `name` and returns it only
 * when the file carries a license we may republish.
 */
export async function findFreePhoto(
  name: string
): Promise<FreePhoto | undefined> {
  const query = name.trim();
  if (query.length < 4) return undefined;

  for (const endpoint of WIKI_ENDPOINTS) {
    const searchUrl =
      `${endpoint}?action=query&format=json&formatversion=2&prop=pageimages` +
      `&piprop=original&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=1`;
    const search = await fetchJson(searchUrl);
    const pages = search?.query?.pages;
    if (!Array.isArray(pages) || pages.length === 0) continue;

    const page: any = pages[0];
    const original: string | undefined = page?.original?.source;
    if (!original) continue;

    // Confirm the matched article is actually about the person we searched for.
    const title: string = page?.title ?? "";
    if (!looksLikeSamePerson(query, title)) continue;

    // And confirm the article describes a *human being*, not a place, club or
    // institution whose name merely looks like a person's. Without this check
    // "Arabia Saudita" or "San Rafael de Alajuela" would be published as if the
    // photo portrayed a newsmaker.
    if (!(await describesAHuman(endpoint, title))) continue;

    // pageimages appends analytics query params; strip them before using the name.
    const fileName = original.split("?")[0].split("/").pop();
    if (!fileName) continue;

    const infoUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2` +
      `&prop=imageinfo&iiprop=url|extmetadata&titles=${encodeURIComponent(`File:${decodeURIComponent(fileName)}`)}`;
    const info = await fetchJson(infoUrl);
    const infoPages = info?.query?.pages;
    if (!Array.isArray(infoPages) || infoPages.length === 0) continue;

    const infoPage: any = infoPages[0];
    const imageInfo = infoPage?.imageinfo?.[0];
    const meta = imageInfo?.extmetadata ?? {};
    const license: string | undefined =
      meta.LicenseShortName?.value ?? meta.License?.value;

    if (!isAcceptedLicense(license)) continue;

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

  return undefined;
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
async function describesAHuman(
  endpoint: string,
  title: string
): Promise<boolean> {
  const url =
    `${endpoint}?action=query&format=json&formatversion=2&prop=extracts` +
    `&exintro=1&explaintext=1&titles=${encodeURIComponent(title)}`;
  const data = await fetchJson(url);
  const pages = data?.query?.pages;
  if (!Array.isArray(pages) || pages.length === 0) return false;

  const extract: string = (pages[0] as any)?.extract ?? "";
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
