import {
  FRESHNESS_DEFAULT_HOURS,
  SECTION_KEYS,
  type SectionKey,
} from "../shared/sections";
import {
  googleNewsFeedUrl,
  isGoogleNewsLink,
  looksLikeArticleUrl,
  resolveGoogleNewsUrl,
  stripOutletSuffix,
} from "./googleNews";

/**
 * Real-time news ingestion.
 *
 * PatriaCR used to ask the model to "write three relevant stories for this
 * slot", which meant every fact came from the model's training data — months
 * stale — and the credited outlet was invented on the spot. This module fixes
 * the root cause: it fetches actual headlines from public RSS feeds of outlets
 * that are already on the editorial whitelist, discards anything older than the
 * freshness window, and hands the newsroom a list of verifiable items. The
 * model then only rewrites what it is given; it is never asked to recall news.
 *
 * Every feed below was verified to respond 200 with real items. Feeds are
 * fetched with a short timeout and failures are non-fatal: a dead feed simply
 * contributes nothing to that run.
 */

export type FeedSource = {
  /** Bare domain used for attribution. Must be on the trusted whitelist. */
  domain: string;
  url: string;
  /** Sections this feed can supply material for. */
  sections: SectionKey[];
  /**
   * `priority` feeds are the outlets the owner asked us to lead with; `backup`
   * feeds are only consulted when the priority tier yields too little fresh,
   * on-topic material. Defaults to `backup` so adding a feed never silently
   * promotes it.
   */
  tier?: "priority" | "backup";
  /**
   * Set when the feed is read through Google News rather than the outlet's own
   * server. Items then carry an opaque redirect link that must be resolved
   * before use.
   */
  viaGoogleNews?: boolean;
  /** Outlet names Google News appends to headlines, used to strip the suffix. */
  outletNames?: string[];
};

/**
 * Organizaciones cuyas publicaciones oficiales se priorizan dentro de
 * Tecnología. No excluyen la cobertura tecnológica general: solo lideran la
 * selección cuando hay noticias frescas sobre inteligencia artificial.
 */
export const AI_FOCUS_TECH_DOMAINS = new Set([
  "openai.com",
  "anthropic.com",
  "aws.amazon.com",
  "openrouter.ai",
  "microsoft.com",
]);

/**
 * Priority registry: the outlets the owner specified, in the sections they
 * specified. Those with a working native feed are read directly; the rest are
 * read through the Google News bridge (see `server/googleNews.ts`).
 *
 * Every URL here was verified to respond with real, recently-dated items before
 * being added. `presidencia.go.cr` is deliberately absent: it exposes no feed
 * and is not indexed by Google News, so there is currently no honest way to
 * ingest it.
 */
export const PRIORITY_FEED_SOURCES: FeedSource[] = [
  // ---- Tecnología --------------------------------------------------------
  {
    domain: "openai.com",
    url: "https://openai.com/news/rss.xml",
    sections: ["tecnologia"],
    tier: "priority",
  },
  {
    // Anthropic does not publish a native newsroom RSS feed. Google News
    // points to the original announcement URL, which is resolved before use.
    domain: "anthropic.com",
    url: googleNewsFeedUrl("site:anthropic.com artificial intelligence", { spanish: false }),
    sections: ["tecnologia"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Anthropic"],
  },
  {
    domain: "aws.amazon.com",
    url: "https://aws.amazon.com/blogs/aws/category/artificial-intelligence/amazon-machine-learning/amazon-bedrock/feed/",
    sections: ["tecnologia"],
    tier: "priority",
  },
  {
    domain: "openrouter.ai",
    url: "https://openrouter.ai/blog/feed.xml",
    sections: ["tecnologia"],
    tier: "priority",
  },
  {
    domain: "microsoft.com",
    url: googleNewsFeedUrl("site:news.microsoft.com artificial intelligence", { spanish: false }),
    sections: ["tecnologia"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Microsoft", "Microsoft News"],
  },
  {
    domain: "thehackernews.com",
    // Read from the outlet's own FeedBurner feed. The Google News bridge was
    // yielding a single item per day and its redirect links cannot be read, so
    // notes from this outlet were being written off a headline alone.
    url: "https://feeds.feedburner.com/TheHackersNews",
    sections: ["tecnologia"],
    tier: "priority",
  },
  {
    domain: "pcmag.com",
    url: googleNewsFeedUrl("pcmag.com", { spanish: false }),
    sections: ["tecnologia"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["PCMag", "PCMag.com", "PCMagazine"],
  },
  {
    domain: "reuters.com",
    url: googleNewsFeedUrl("reuters.com technology", { spanish: false }),
    sections: ["tecnologia"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Reuters"],
  },
  // ---- Internacionales ---------------------------------------------------
  {
    domain: "foxnews.com",
    url: "https://moxie.foxnews.com/google-publisher/world.xml",
    sections: ["internacionales"],
    tier: "priority",
  },
  {
    domain: "bbc.com",
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
    sections: ["internacionales"],
    tier: "priority",
  },
  {
    domain: "bbc.com",
    url: "https://feeds.bbci.co.uk/mundo/rss.xml",
    sections: ["internacionales"],
    tier: "priority",
  },
  {
    domain: "reuters.com",
    url: googleNewsFeedUrl("reuters.com world", { spanish: false }),
    sections: ["internacionales"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Reuters"],
  },
  // ---- Nacionales y política --------------------------------------------
  {
    domain: "digital506.com",
    url: "https://digital506.com/feed/",
    sections: ["nacionales", "politica"],
    tier: "priority",
  },
  {
    domain: "trivisioncr.com",
    url: googleNewsFeedUrl("trivisioncr.com"),
    sections: ["nacionales", "politica"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Trivisión", "Trivision", "TrivisiónCR"],
  },
  {
    domain: "sinartdigital.com",
    url: googleNewsFeedUrl("sinartdigital.com"),
    sections: ["nacionales", "politica"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["SINART", "Sinart Digital", "SINART Digital"],
  },
  {
    domain: "diarioextra.com",
    url: googleNewsFeedUrl("diarioextra.com"),
    sections: ["nacionales", "politica", "sucesos", "deportes"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Diario Extra", "DiarioExtra"],
  },
  // ---- Sucesos -----------------------------------------------------------
  {
    domain: "crhoy.com",
    url: googleNewsFeedUrl("crhoy.com"),
    sections: ["sucesos", "nacionales", "politica", "deportes", "entretenimiento"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["CR Hoy", "CRHoy", "CRHoy.com"],
  },
  // ---- Negocios ----------------------------------------------------------
  {
    domain: "nytimes.com",
    url: "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml",
    sections: ["negocios"],
    tier: "priority",
  },
  {
    domain: "ft.com",
    url: "https://www.ft.com/rss/home",
    sections: ["negocios"],
    tier: "priority",
  },
  {
    domain: "economist.com",
    url: "https://www.economist.com/business/rss.xml",
    sections: ["negocios"],
    tier: "priority",
  },
  {
    domain: "economist.com",
    url: "https://www.economist.com/finance-and-economics/rss.xml",
    sections: ["negocios"],
    tier: "priority",
  },
  {
    domain: "forbes.com",
    url: "https://www.forbes.com/business/feed/",
    sections: ["negocios"],
    tier: "priority",
  },
  {
    domain: "forbes.com",
    url: "https://www.forbes.com/innovation/feed/",
    sections: ["tecnologia", "negocios"],
    tier: "priority",
  },
  {
    domain: "reuters.com",
    url: googleNewsFeedUrl("reuters.com business", { spanish: false }),
    sections: ["negocios"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Reuters"],
  },
  // ---- Deportes ----------------------------------------------------------
  {
    domain: "everardoherrera.com",
    url: googleNewsFeedUrl("everardoherrera.com"),
    sections: ["deportes"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Everardo Herrera", "Columbia Deportiva"],
  },
  {
    domain: "hoyeneldeportecr.com",
    url: googleNewsFeedUrl("hoyeneldeportecr.com"),
    sections: ["deportes"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Hoy en el Deporte", "HoyEnElDeporte"],
  },
  // ---- Entretenimiento ---------------------------------------------------
  {
    domain: "billboard.com",
    url: "https://www.billboard.com/feed/",
    sections: ["entretenimiento"],
    tier: "priority",
  },
  {
    domain: "bbc.com",
    // The topic feed went empty; the culture section feed is the live equivalent.
    url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml",
    sections: ["entretenimiento"],
    tier: "priority",
  },
  {
    domain: "ew.com",
    url: googleNewsFeedUrl("ew.com", { spanish: false }),
    sections: ["entretenimiento"],
    tier: "priority",
    viaGoogleNews: true,
    outletNames: ["Entertainment Weekly", "EW.com", "EW"],
  },
];

/**
 * Backup registry. These outlets are all on the editorial whitelist and expose
 * reliable native feeds; they fill a section only when the priority tier does
 * not supply enough fresh, on-topic material for it.
 */
export const BACKUP_FEED_SOURCES: FeedSource[] = [
  // ---- Costa Rica -------------------------------------------------------
  {
    domain: "nacion.com",
    url: "https://www.nacion.com/arc/outboundfeeds/rss/?outputType=xml",
    sections: ["nacionales", "sucesos", "politica", "deportes", "negocios"],
  },
  {
    domain: "delfino.cr",
    url: "https://delfino.cr/feed",
    sections: ["nacionales", "politica", "sucesos"],
  },
  {
    domain: "elmundo.cr",
    url: "https://www.elmundo.cr/feed/",
    sections: ["nacionales", "politica", "sucesos", "negocios"],
  },
  {
    domain: "repretel.com",
    url: "https://www.repretel.com/feed/",
    sections: ["sucesos", "nacionales", "deportes", "entretenimiento"],
  },
  {
    domain: "semanariouniversidad.com",
    url: "https://semanariouniversidad.com/feed/",
    sections: ["nacionales", "politica"],
  },
  {
    domain: "monumental.co.cr",
    url: "https://www.monumental.co.cr/feed/",
    sections: ["nacionales", "deportes", "sucesos", "politica"],
  },
  {
    domain: "vozdeguanacaste.com",
    url: "https://vozdeguanacaste.com/feed/",
    sections: ["nacionales"],
  },
  {
    domain: "qcostarica.com",
    url: "https://qcostarica.com/feed/",
    sections: ["nacionales", "negocios"],
  },
  // ---- International ----------------------------------------------------
  {
    domain: "bbc.com",
    url: "https://feeds.bbci.co.uk/mundo/rss.xml",
    sections: ["internacionales", "negocios", "tecnologia"],
  },
  {
    domain: "elpais.com",
    url: "https://elpais.com/rss/elpais/portada.xml",
    sections: ["internacionales", "negocios"],
  },
  {
    domain: "france24.com",
    url: "https://www.france24.com/es/rss",
    sections: ["internacionales"],
  },
  {
    domain: "aa.com.tr",
    url: "https://www.aa.com.tr/es/rss/default?cat=guncel",
    sections: ["internacionales"],
  },
  // ---- Sport ------------------------------------------------------------
  {
    domain: "as.com",
    url: "https://as.com/rss/futbol/internacional.xml",
    sections: ["deportes"],
  },
  // ---- Technology -------------------------------------------------------
  {
    domain: "techcrunch.com",
    url: "https://techcrunch.com/feed/",
    sections: ["tecnologia", "negocios"],
  },
  {
    domain: "hipertextual.com",
    url: "https://hipertextual.com/feed",
    sections: ["tecnologia"],
  },
  {
    domain: "theverge.com",
    url: "https://www.theverge.com/rss/index.xml",
    sections: ["tecnologia"],
  },
  // ---- Business ---------------------------------------------------------
  {
    domain: "wsj.com",
    url: "https://feeds.a.dj.com/rss/RSSMarketsMain.xml",
    sections: ["negocios"],
  },
  {
    domain: "cnbc.com",
    url: "https://www.cnbc.com/id/100003114/device/rss/rss.html",
    sections: ["negocios"],
  },
  // ---- Entertainment ----------------------------------------------------
  {
    domain: "variety.com",
    url: "https://variety.com/feed/",
    sections: ["entretenimiento"],
  },
  {
    domain: "hollywoodreporter.com",
    url: "https://www.hollywoodreporter.com/feed/",
    sections: ["entretenimiento"],
  },
  {
    domain: "billboard.com",
    url: "https://www.billboard.com/feed/",
    sections: ["entretenimiento"],
  },
];

/** A single real headline pulled from a feed. */
export type FeedItem = {
  title: string;
  /** Feed summary/description, stripped of markup. */
  summary: string;
  link: string;
  /** Publication instant in epoch milliseconds (UTC). */
  publishedAt: number;
  /** Bare domain of the outlet that published it. */
  domain: string;
};

/**
 * Default freshness window. Kept as a re-export of the shared editorial setting
 * so the ingestion layer and the admin panel can never drift apart.
 */
export const DEFAULT_FRESHNESS_HOURS = FRESHNESS_DEFAULT_HOURS;

const decodeEntities = (raw: string): string =>
  raw
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code: string) =>
      String.fromCharCode(Number(code))
    )
    .replace(/&#x([0-9a-f]+);/gi, (_m, code: string) =>
      String.fromCharCode(parseInt(code, 16))
    )
    // Ampersand last, so the escapes above are not corrupted.
    .replace(/&amp;/gi, "&");

/** Removes CDATA wrappers, HTML tags and collapses whitespace. */
export const cleanFeedText = (raw: string): string =>
  decodeEntities(
    (raw ?? "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]*>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();

const firstTag = (block: string, ...names: string[]): string => {
  for (const name of names) {
    const match = block.match(
      new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i")
    );
    if (match?.[1]) return match[1];
  }
  return "";
};

/** Atom entries carry the URL in an attribute rather than in the text node. */
const atomLink = (block: string): string => {
  const match = block.match(
    /<link[^>]*rel=["']?alternate["']?[^>]*href=["']([^"']+)["']/i
  ) ?? block.match(/<link[^>]*href=["']([^"']+)["']/i);
  return match?.[1] ?? "";
};

/**
 * Minimal RSS 2.0 / Atom parser. A dependency-free regex parser is enough here:
 * the goal is title, summary, link and date, and news feeds are shallow and
 * well-formed. Anything it cannot read is skipped rather than guessed.
 */
export const parseFeed = (xml: string, domain: string): FeedItem[] => {
  const blocks = [
    ...(xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []),
    ...(xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? []),
  ];

  const items: FeedItem[] = [];
  for (const block of blocks) {
    const title = cleanFeedText(firstTag(block, "title"));
    if (!title) continue;

    const summary = cleanFeedText(
      firstTag(block, "description", "summary", "content:encoded", "content")
    ).slice(0, 700);

    const rawLink = cleanFeedText(firstTag(block, "link")) || atomLink(block);
    const dateText = cleanFeedText(
      firstTag(block, "pubDate", "published", "updated", "dc:date")
    );
    const parsed = dateText ? Date.parse(dateText) : Number.NaN;
    // No readable date means the item cannot be proven fresh, so it is dropped.
    if (!Number.isFinite(parsed)) continue;

    items.push({
      title,
      summary,
      link: rawLink,
      publishedAt: parsed,
      domain,
    });
  }
  return items;
};

/** Keeps only items published inside the freshness window. */
export const filterFresh = (
  items: FeedItem[],
  freshnessHours = DEFAULT_FRESHNESS_HOURS,
  now = Date.now()
): FeedItem[] => {
  const cutoff = now - freshnessHours * 60 * 60 * 1000;
  return items.filter(
    // Future-dated items are also rejected: a feed clock skew of a few minutes
    // is tolerated, anything beyond that is bad data.
    item => item.publishedAt >= cutoff && item.publishedAt <= now + 30 * 60 * 1000
  );
};

/** Drops items whose titles repeat, keeping the earliest occurrence. */
export const dedupeItems = (items: FeedItem[]): FeedItem[] => {
  const seen = new Set<string>();
  const unique: FeedItem[] = [];
  for (const item of items) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9áéíóúñ ]/gi, "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
};

const FETCH_TIMEOUT_MS = 8000;

/** Fetches and parses one feed. Never throws; a failure yields an empty list. */
export async function fetchFeed(source: FeedSource): Promise<FeedItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        // Some outlets reject unknown agents; identifying the bot is also the
        // courteous thing to do.
        "User-Agent":
          "Mozilla/5.0 (compatible; PatriaCRBot/1.0; +https://patriacr.com)",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
    });
    if (!response.ok) {
      console.error(`[feeds] ${source.domain} responded ${response.status}`);
      return [];
    }
    const items = parseFeed(await response.text(), source.domain);
    return source.viaGoogleNews ? await resolveBridgedItems(items, source) : items;
  } catch (error) {
    console.error(
      `[feeds] ${source.domain} failed:`,
      error instanceof Error ? error.message : error
    );
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * How many Google News items we bother resolving per feed. Each resolution is
 * two HTTP round-trips, so this caps the cost of a run; the feed is newest-first
 * so the newest items are the ones resolved.
 */
const MAX_BRIDGED_RESOLUTIONS = 20;
/**
 * Costa Rican outlets are the ones the owner cares about most and they are all
 * read through the bridge, so capping them at 8 headlines per run was throwing
 * away relevant national coverage. Resolution is two cheap HTTP hops, so a
 * higher ceiling is affordable.
 */

/**
 * Turns Google News items into usable ones: strips the " - Outlet" suffix from
 * the headline and replaces the opaque redirect with the article's real URL.
 * Items that cannot be resolved are dropped rather than published with a link
 * that does not point at the story.
 */
export async function resolveBridgedItems(
  items: FeedItem[],
  source: FeedSource
): Promise<FeedItem[]> {
  const candidates = items
    .slice()
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, MAX_BRIDGED_RESOLUTIONS);

  const resolved = await Promise.all(
    candidates.map(async item => {
      const title = stripOutletSuffix(item.title, source.outletNames ?? []);
      if (!isGoogleNewsLink(item.link)) {
        return looksLikeArticleUrl(item.link) ? { ...item, title } : null;
      }
      const link = await resolveGoogleNewsUrl(item.link);
      if (!link) return null;
      return { ...item, title, link };
    })
  );

  const usable = resolved.filter((item): item is FeedItem => item !== null);
  if (usable.length === 0 && candidates.length > 0) {
    console.error(`[feeds] ${source.domain}: no Google News link could be resolved`);
  }
  return usable;
}

/** Every registered feed, priority tier first. */
export const FEED_SOURCES: FeedSource[] = [
  ...PRIORITY_FEED_SOURCES,
  ...BACKUP_FEED_SOURCES,
];

/** Feeds registered for a section, optionally restricted to one tier. */
export const sourcesForSection = (
  section: SectionKey,
  tier?: "priority" | "backup"
): FeedSource[] =>
  FEED_SOURCES.filter(
    source =>
      source.sections.includes(section) &&
      (tier === undefined || (source.tier ?? "backup") === tier)
  );

/**
 * Topical keywords per section.
 *
 * A general-interest feed such as `nacion.com` mixes politics, crime and
 * football in one stream, so feed membership alone is not enough: without this
 * filter a football fixture ends up in Business. Matching is done on the title
 * plus summary, accent-insensitively.
 *
 * `nacionales` has no keyword list on purpose — it is the catch-all section for
 * Costa Rican news that does not belong to a more specific one.
 *
 * English terms are included for every section fed by an English-language feed
 * (NYT, FT, Forbes, Reuters, Billboard, The Verge...). Without them a Spanish-only
 * list scored those headlines at zero and the section was starved: a measured run
 * had 103 fresh Business items and selected none of them.
 */
const SECTION_KEYWORDS: Partial<Record<SectionKey, string[]>> = {
  sucesos: [
    "homicidio", "asesinato", "balacera", "disparo", "arma", "detenido",
    "detencion", "captura", "allanamiento", "oij", "fuerza publica", "policia",
    "fiscalia", "juez", "tribunal", "condena", "carcel", "prision", "robo",
    "asalto", "hurto", "narcotrafico", "droga", "cocaina", "accidente",
    "choque", "atropello", "incendio", "rescate", "ahogado", "muerte",
    "muerto", "victima", "herido", "sismo", "temblor", "terremoto",
    "inundacion", "emergencia", "desaparecido", "violacion", "abuso",
    "femicidio", "secuestro", "estafa", "corrupcion", "denuncia",
    // English
    "murder", "killed", "shooting", "stabbing", "arrested", "arrest",
    "police", "prosecutor", "sentenced", "convicted", "prison", "robbery",
    "trafficking", "cartel", "crash", "wildfire", "earthquake", "flood",
    "rescued", "missing", "assault", "kidnapping", "fraud",
  ],
  politica: [
    "asamblea legislativa", "diputado", "diputada", "congresista", "presidente",
    "presidencia", "casa presidencial", "gobierno", "ministro", "ministra",
    "ministerio", "partido", "eleccion", "electoral", "tse", "campana",
    "candidato", "candidata", "referendo", "proyecto de ley", "ley",
    "constitucion", "constitucional", "sala iv", "contraloria", "defensoria",
    "veto", "plenario", "reforma", "magistrado", "poder judicial",
    "municipalidad", "alcalde", "alcaldesa", "concejo", "regidores",
    // English
    "congress", "senate", "lawmaker", "parliament", "election", "ballot",
    "candidate", "campaign", "white house", "governor", "mayor", "supreme court",
    "legislation", "bill ", "impeachment", "cabinet", "minister",
  ],
  deportes: [
    "futbol", "gol", "goles", "partido", "liga", "torneo", "copa", "seleccion",
    "mundial", "eliminatoria", "concacaf", "fifa", "uefa", "champions",
    "saprissa", "alajuelense", "herediano", "cartagines", "liga deportiva",
    "estadio", "entrenador", "tecnico", "jugador", "jugadora", "futbolista",
    "fichaje", "traspaso", "atleta", "atletismo", "ciclismo", "natacion",
    "surf", "boxeo", "tenis", "baloncesto", "nba", "beisbol", "olimpico",
    "olimpiadas", "medalla", "campeonato", "clasico", "fecha fifa",
    // English
    "soccer", "football", "world cup", "goalkeeper", "striker", "transfer window",
    "playoff", "playoffs", "nfl", "mlb", "nhl", "olympics", "olympic",
    "championship", "tournament", "coach", "seahawks", "quarterback",
  ],
  tecnologia: [
    "tecnologia", "inteligencia artificial", "software",
    "hardware", "aplicacion", "app", "internet", "ciberseguridad", "hacker",
    "ciberataque", "datos", "startup", "algoritmo", "chip", "semiconductor",
    "smartphone", "telefono", "computadora", "robot", "robotaxi", "openai",
    "google", "apple", "microsoft", "meta", "amazon", "nvidia", "tesla",
    "criptomoneda", "bitcoin", "blockchain", "satelite", "espacial", "nasa",
    "spacex", "digital", "plataforma", "red social", "streaming", "5g",
    "telecomunicaciones", "innovacion", "anthropic", "claude", "bedrock",
    "openrouter", "copilot", "azure ai", "modelo de lenguaje", "modelos de lenguaje",
    "ia generativa", "agentes de ia", "seguridad de ia",
    // English
    "artificial intelligence", "machine learning", "cybersecurity", "malware",
    "ransomware", "data breach", "vulnerability", "gadget", "iphone", "android",
    "cloud", "quantum", "rocket", "satellite", "self-driving", "chatbot",
    "generative ai", "large language model", "foundation model", "llm", "ai agent",
    "ai agents", "ai safety", "model card", "copilot", "azure ai",
  ],
  negocios: [
    "economia", "economico", "empresa", "empresarial", "negocio", "mercado",
    "bolsa", "acciones", "inversion", "inversionista", "banco", "bancario",
    "bccr", "tipo de cambio", "dolar", "colon", "inflacion", "ipc",
    "desempleo", "empleo", "salario", "impuesto", "fiscal", "hacienda",
    "presupuesto", "deuda", "fmi", "exportacion", "importacion", "comercio",
    "aranceles", "zona franca", "procomer", "turismo", "aerolinea",
    "inmobiliario", "pib", "crecimiento", "recesion", "fusion", "adquisicion",
    "ganancias", "ingresos", "startup", "financiamiento", "tarifa",
    // English
    "economy", "economic", "market", "markets", "stocks", "stock", "shares",
    "wall street", "nasdaq", "dow jones", "s&p", "investor", "investors",
    "bank", "banking", "federal reserve", "the fed", "interest rate",
    "inflation", "recession", "gdp", "unemployment", "jobs report", "wages",
    "tariff", "tariffs", "trade deficit", "trade deal", "exports", "imports",
    "earnings", "revenue", "profit", "sales", "merger", "acquisition",
    "ipo", "funding round", "valuation", "layoffs", "ceo", "bond", "yields",
    "consumer", "retail", "airline", "housing", "mortgage", "bullish", "bearish",
  ],
  entretenimiento: [
    "pelicula", "cine", "serie", "netflix", "disney", "hbo", "estreno",
    "actor", "actriz", "director", "festival", "premio", "oscar", "grammy",
    "emmy", "musica", "cancion", "album", "disco", "concierto", "gira",
    "cantante", "artista", "banda", "farandula", "celebridad", "televisión",
    "television", "reality", "teatro", "espectaculo", "billboard",
    "hollywood", "taquilla", "streaming", "podcast", "influencer",
    // English
    "movie", "film", "box office", "trailer", "premiere", "sequel", "casting",
    "actress", "singer", "rapper", "song", "single", "tour", "concert",
    "record label", "chart", "hot 100", "awards", "red carpet", "showrunner",
    "spotify", "apple music", "sony music", "universal music", "rock", "pop star",
  ],
  internacionales: [
    "internacional", "mundial", "global", "guerra", "conflicto", "ataque",
    "militar", "tropas", "onu", "otan", "union europea", "cumbre", "tratado",
    "sancion", "diplomatico", "embajada", "canciller", "migracion",
    "migrante", "refugiado", "frontera", "eeuu", "estados unidos", "china",
    "rusia", "ucrania", "israel", "gaza", "iran", "venezuela", "nicaragua",
    "panama", "mexico", "colombia", "brasil", "argentina", "europa", "asia",
    "africa", "medio oriente", "elecciones", "presidente", "gobierno",
    // English
    "war", "ceasefire", "airstrike", "troops", "nato", "united nations",
    "european union", "summit", "treaty", "sanctions", "diplomat", "embassy",
    "migrants", "refugees", "border", "ukraine", "russia", "israel", "gaza",
    "iran", "venezuela", "nicaragua", "beijing", "moscow", "kremlin",
  ],
};

/** Strips accents and lowercases so keyword matching is robust. */
const normalizeForMatch = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/**
 * Whole-word keyword matching.
 *
 * Plain substring matching produced absurd classifications: the Technology
 * keyword `"ia "` matched "Aust*ria* registra", "rabia paralitica" and "Liber*ia*
 * recibe", so cattle disease and hospital awards were scored as tech stories and
 * pushed out of the sections they belonged to. Anchoring each keyword to word
 * boundaries fixes it while still matching multi-word phrases.
 */
const keywordMatches = (haystack: string, keyword: string): boolean => {
  const needle = keyword.trim();
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // \b does not fire next to non-ASCII letters, so the boundaries are explicit.
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(haystack);
};

/**
 * True when an item plausibly belongs to the section. Sections without a
 * keyword list accept everything their feeds provide.
 */
export const matchesSection = (item: FeedItem, section: SectionKey): boolean => {
  const keywords = SECTION_KEYWORDS[section];
  if (!keywords || keywords.length === 0) return true;
  const haystack = normalizeForMatch(`${item.title} ${item.summary}`);
  return keywords.some(keyword => keywordMatches(haystack, keyword));
};

/**
 * How strongly an item belongs to a section. Words in the headline count triple
 * because a title states what a story is actually about, while the summary may
 * merely mention something in passing.
 *
 * Plain `matchesSection` is too permissive on its own: a football fixture whose
 * summary happens to say "mercado" matched Business. Scoring lets the caller
 * keep an item only for the section that fits it best.
 */
export const sectionScore = (item: FeedItem, section: SectionKey): number => {
  const keywords = SECTION_KEYWORDS[section];
  if (!keywords || keywords.length === 0) return 0;
  const title = normalizeForMatch(item.title);
  const summary = normalizeForMatch(item.summary);
  let score = 0;
  for (const keyword of keywords) {
    if (keywordMatches(title, keyword)) score += 3;
    else if (keywordMatches(summary, keyword)) score += 1;
  }
  return score;
};

/**
 * Costa Rican outlets. Anything they publish is national news by definition, so
 * `nacionales` may claim it even when a thematic section scores higher. Without
 * this the country section was left with one item out of 38 fresh ones, while
 * stories such as the government's complaint against the Supreme Court justices
 * or the Comptroller's warning over water tariffs disappeared from it.
 */
const COSTA_RICA_DOMAINS = new Set([
  "crhoy.com",
  "diarioextra.com",
  "digital506.com",
  "trivisioncr.com",
  "sinartdigital.com",
  "nacion.com",
  "delfino.cr",
  "elmundo.cr",
  "repretel.com",
  "semanariouniversidad.com",
  "monumental.co.cr",
  "vozdeguanacaste.com",
  "qcostarica.com",
  "everardoherrera.com",
  "hoyeneldeportecr.com",
]);

/** True when the item comes from a Costa Rican outlet on the whitelist. */
export const isCostaRicanOutlet = (item: FeedItem): boolean =>
  COSTA_RICA_DOMAINS.has(item.domain.toLowerCase());

/**
 * True when no other section scores higher for this item. Ties are resolved in
 * favour of the section being asked about, so a story genuinely spanning two
 * beats can appear in either rather than vanishing from both.
 *
 * The comparison is deliberately lenient: requiring a strict maximum meant a
 * headline that scored 4 for its own section and 5 for a neighbouring one was
 * dropped from both runs of that section, even though it was perfectly on topic.
 * An item is now accepted when it scores at all and stays within
 * `SECTION_SCORE_TOLERANCE` of the best-scoring section.
 */
const SECTION_SCORE_TOLERANCE = 3;

/**
 * Outlets whose article pages cannot be downloaded by this server. Reuters
 * answers 401 and PCMag 403, so a note built from one of them is written off the
 * feed's own summary — which produced the one-paragraph Technology notes the
 * editor rejected. They stay in the registry (their headlines are still a valid
 * signal of what happened) but rank below outlets we can actually read.
 */
const UNREADABLE_DOMAINS = new Set(["reuters.com", "pcmag.com", "ft.com", "economist.com"]);

/** True when the outlet's article body cannot be fetched, only its headline. */
export const isUnreadableOutlet = (item: FeedItem): boolean =>
  UNREADABLE_DOMAINS.has(item.domain.toLowerCase());

/**
 * Shopping and listings content: discounts, "best deals", buying guides and
 * "how to watch" streaming notices. PCMag publishes dozens of these a day and,
 * because selection sorted purely by time, they crowded out real reporting.
 * None of it is news, so none of it should ever become a PatriaCR note.
 */
const COMMERCIAL_PATTERNS = [
  /\bdeals?\b/i,
  /\b\d{1,3}%\s*off\b/i,
  /\bsave\s+\$?\d/i,
  /\bcoupon|discount|price drop|lowest price\b/i,
  /\bhow to watch\b/i,
  /\blivestream\b/i,
  /\bbest\b.*\b(laptops?|monitors?|deals?|phones?|tablets?|headphones?)\b/i,
  /\bofertas?\b|\bdescuento/i,
  /\bc[oó]mo ver\b.*\b(en vivo|online)\b/i,
];

/** True when the item is shopping, listings or streaming-guide content. */
export const isCommercialItem = (item: FeedItem): boolean => {
  const haystack = `${item.title} ${item.summary ?? ""}`;
  if (/\/deals\//i.test(item.link)) return true;
  return COMMERCIAL_PATTERNS.some(pattern => pattern.test(haystack));
};

/**
 * Newest first, but outlets we can read come ahead of outlets we cannot, so a
 * readable article three hours older wins over a headline-only one. Writing from
 * a full article is what keeps a note faithful to its source.
 */
export const rankItems = (a: FeedItem, b: FeedItem): number => {
  const readable = Number(isUnreadableOutlet(a)) - Number(isUnreadableOutlet(b));
  if (readable !== 0) return readable;
  return b.publishedAt - a.publishedAt;
};

/** True when an item belongs to an official AI provider the editor prioritizes. */
export const isAiFocusedTechnologySource = (item: FeedItem): boolean =>
  AI_FOCUS_TECH_DOMAINS.has(item.domain.toLowerCase());

/**
 * Technology keeps its normal readability/freshness ordering, but fresh items
 * from official AI providers lead the section before broader technology news.
 */
export const rankTechnologyItems = (a: FeedItem, b: FeedItem): number => {
  const focusDifference =
    Number(isAiFocusedTechnologySource(b)) - Number(isAiFocusedTechnologySource(a));
  return focusDifference !== 0 ? focusDifference : rankItems(a, b);
};

export const isBestSection = (item: FeedItem, section: SectionKey): boolean => {
  const own = sectionScore(item, section);
  if (own === 0) return false;
  const best = Math.max(
    ...SECTION_KEYS.map(other => sectionScore(item, other))
  );
  return own + SECTION_SCORE_TOLERANCE >= best;
};

/**
 * Selects, from a batch of fresh items, those that genuinely belong to a
 * section: the ones this section scores highest for, plus — for `nacionales`,
 * the catch-all — anything no specific section claims.
 */
export const selectForSection = (
  items: FeedItem[],
  section: SectionKey
): FeedItem[] => {
  // `nacionales` is the country section: every story from a Costa Rican outlet
  // qualifies, regardless of which thematic section scores highest for it.
  if (section === "nacionales") {
    return items
      .filter(
        item =>
          !isCommercialItem(item) &&
          (isCostaRicanOutlet(item) || isBestSection(item, section))
      )
      .sort((a, b) => b.publishedAt - a.publishedAt);
  }

  return items
    .filter(item => !isCommercialItem(item) && isBestSection(item, section))
    .sort(section === "tecnologia" ? rankTechnologyItems : rankItems);
};

/**
 * Minimum on-topic items a section needs from the priority tier before we stop
 * looking. Below this we also consult the backup tier, which is exactly the
 * owner's instruction: lead with their outlets, and if those have nothing new
 * and relevant, fall back to other trusted press.
 */
const PRIORITY_SUFFICIENCY_THRESHOLD = 4;

/** Reads a tier's feeds for one section and returns its on-topic fresh items. */
const collectTier = async (
  section: SectionKey,
  tier: "priority" | "backup",
  freshnessHours: number
): Promise<FeedItem[]> => {
  const sources = sourcesForSection(section, tier);
  if (sources.length === 0) return [];
  const batches = await Promise.all(sources.map(source => fetchFeed(source)));
  return selectForSection(dedupeItems(filterFresh(batches.flat(), freshnessHours)), section);
};

/**
 * Fresh, deduplicated, newest-first headlines available for one section.
 *
 * The priority tier (the owner's outlets) is read first; the backup tier is only
 * consulted when priority yields too little. Returns an empty array when nothing
 * recent exists anywhere — the newsroom treats that as "publish nothing", which
 * is the whole point of the freshness work.
 */
export async function collectFreshItems(
  section: SectionKey,
  freshnessHours = DEFAULT_FRESHNESS_HOURS,
  limit = 18
): Promise<FeedItem[]> {
  const priority = await collectTier(section, "priority", freshnessHours);
  if (priority.length >= PRIORITY_SUFFICIENCY_THRESHOLD) {
    return priority.slice(0, limit);
  }

  const backup = await collectTier(section, "backup", freshnessHours);
  // Priority items stay ahead of backup ones even when slightly older, so the
  // owner's outlets lead the section whenever they have anything to say.
  const seen = new Set(priority.map(item => item.link));
  const merged = [...priority, ...backup.filter(item => !seen.has(item.link))];
  return merged.slice(0, limit);
}

/** Sections that currently have no feed registered. Used by the test suite. */
export const sectionsWithoutFeeds = (): SectionKey[] =>
  SECTION_KEYS.filter(section => sourcesForSection(section).length === 0);

/** Sections with no *priority* feed registered. Surfaced in the admin panel. */
export const sectionsWithoutPriorityFeeds = (): SectionKey[] =>
  SECTION_KEYS.filter(section => sourcesForSection(section, "priority").length === 0);
