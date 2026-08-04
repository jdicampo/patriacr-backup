/**
 * Google News bridge for outlets that publish no usable RSS feed of their own.
 *
 * Several of the outlets the owner asked us to prioritise cannot be read
 * directly: Reuters retired its public feeds, PCMag sits behind a Cloudflare
 * challenge, and most Costa Rican newsrooms (CR Hoy, Diario Extra, Trivisión,
 * SINART, Everardo Herrera, Hoy en el Deporte) simply do not expose one.
 *
 * Google News does publish a per-outlet feed, so we read the headline there and
 * then resolve the opaque `news.google.com/rss/articles/<id>` link back to the
 * article on the outlet's own site. Storing the resolved URL matters: the whole
 * point of the freshness work is that every published story links to a real,
 * checkable page.
 *
 * Caveat, deliberately handled defensively: the resolver calls an undocumented
 * Google endpoint. If it ever changes, `resolveGoogleNewsUrl` returns null, the
 * item is dropped, and the run continues on the outlets that do have feeds.
 */

const RESOLVE_TIMEOUT_MS = 9000;

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/** Builds the Google News search feed URL for one outlet. */
export const googleNewsFeedUrl = (
  domain: string,
  { days = 2, spanish = true }: { days?: number; spanish?: boolean } = {}
): string => {
  const locale = spanish
    ? "hl=es-419&gl=CR&ceid=CR:es-419"
    : "hl=en-US&gl=US&ceid=US:en";
  const query = encodeURIComponent(`when:${days}d site:${domain}`);
  return `https://news.google.com/rss/search?q=${query}&${locale}`;
};

/** True for the opaque Google News redirect links found in those feeds. */
export const isGoogleNewsLink = (url: string): boolean =>
  /^https?:\/\/news\.google\.com\/rss\/articles\//i.test(url);

/** Extracts the article id from a Google News redirect link. */
export const googleNewsArticleId = (url: string): string | null =>
  url.match(/\/rss\/articles\/([A-Za-z0-9_-]+)/)?.[1] ?? null;

/**
 * A resolved URL is only useful if it points at an actual article rather than
 * the outlet's front page or a generic endpoint. Resolution for a few outlets
 * was observed to return things like `/vote/` or `/index.php?view`, so we
 * require a path with real depth and reject known non-article shapes.
 */
export const looksLikeArticleUrl = (url: string): boolean => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(parsed.protocol)) return false;

  const path = parsed.pathname.replace(/\/+$/, "");
  if (path.length < 12) return false;
  if (/\.(php|aspx?|cgi)$/i.test(path)) return false;
  if (/^\/(vote|search|tag|tags|autor|author|categoria|category|page)\b/i.test(path)) {
    return false;
  }
  // Real article slugs carry several words; section indexes do not.
  const slug = path.split("/").filter(Boolean).pop() ?? "";
  return slug.split(/[-_]/).filter(Boolean).length >= 3;
};

const fetchText = async (
  url: string,
  init?: { method?: string; body?: string; headers?: Record<string, string> }
): Promise<string | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RESOLVE_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: init?.method ?? "GET",
      body: init?.body,
      signal: controller.signal,
      headers: { "User-Agent": BROWSER_UA, ...(init?.headers ?? {}) },
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Builds the `f.req` payload the batchexecute endpoint expects. The shape is
 * dictated by Google's internal RPC ("garturlreq"); the placeholder "X" values
 * are inert but required positionally.
 */
export const buildResolveBody = (
  articleId: string,
  timestamp: number,
  signature: string
): string => {
  const inner = JSON.stringify([
    "garturlreq",
    [
      ["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1],
      "X",
      "X",
      1,
      [1, 1, 1],
      1,
      1,
      null,
      0,
      0,
      null,
      0,
    ],
    articleId,
    timestamp,
    signature,
  ]);
  return new URLSearchParams({
    "f.req": JSON.stringify([[["Fbv4je", inner]]]),
  }).toString();
};

/** Pulls the resolved URL out of the batchexecute response envelope. */
export const parseResolveResponse = (raw: string): string | null => {
  const match = raw.match(/\\"garturlres\\",\\"(https?:[^\\"]+)/);
  if (!match) return null;
  return match[1].replace(/\\\//g, "/");
};

/**
 * Resolves a Google News link to the outlet's own article URL, or null when it
 * cannot be resolved or the result does not look like an article.
 */
export async function resolveGoogleNewsUrl(link: string): Promise<string | null> {
  const articleId = googleNewsArticleId(link);
  if (!articleId) return null;

  const html = await fetchText(`https://news.google.com/rss/articles/${articleId}`);
  if (!html) return null;

  const signature = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
  const timestamp = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
  if (!signature || !timestamp) return null;

  const raw = await fetchText(
    "https://news.google.com/_/DotsSplashUi/data/batchexecute",
    {
      method: "POST",
      body: buildResolveBody(articleId, Number(timestamp), signature),
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
    }
  );
  if (!raw) return null;

  const resolved = parseResolveResponse(raw);
  if (!resolved || !looksLikeArticleUrl(resolved)) return null;
  return resolved;
}

/**
 * Google News appends " - Outlet Name" to every headline. Removing it keeps the
 * material handed to the newsroom consistent with items from native feeds.
 */
export const stripOutletSuffix = (title: string, outletHints: string[]): string => {
  for (const hint of outletHints) {
    const suffix = ` - ${hint}`;
    if (title.toLowerCase().endsWith(suffix.toLowerCase())) {
      return title.slice(0, -suffix.length).trim();
    }
  }
  // Fall back to trimming any trailing " - Something" of reasonable length.
  const generic = title.match(/^(.*?)\s+-\s+[^-]{2,40}$/);
  return (generic?.[1] ?? title).trim();
};
