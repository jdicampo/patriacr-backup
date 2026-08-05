/**
 * Fetches the full text of the articles behind feed items.
 *
 * The automated newsroom used to write from an RSS title plus 400 characters of
 * summary. That is not enough material to produce a note that follows the
 * original story's structure and length, which is what the newsroom now asks
 * for: the model had nothing to follow, so it padded and shortened at will.
 *
 * This module closes that gap with plain HTTP — no model call, so no extra cost
 * per note. Failure is always non-fatal: an item whose page cannot be read
 * keeps its feed summary, so a paywall or a timeout degrades the material for
 * one story instead of sinking the round.
 */

import type { FeedItem } from "./newsFeeds";
import { fetchPage } from "./sourceIngest";

/** A feed item plus the body text of its article, when it could be read. */
export type EnrichedFeedItem = FeedItem & {
  /** Article body as plain text. Absent when the page could not be read. */
  fullText?: string;
  /**
   * True when `fullText` is the whole article, false when the cap trimmed it.
   * The prompt uses this to tell the writer to close the story itself instead of
   * reproducing an artificial cut.
   */
  fullTextComplete?: boolean;
};

/**
 * Per-article cap. Keeps a dozen articles inside the model's context window.
 *
 * Raised from 6000 after a published note ended mid-word: the writer is now told
 * to follow the source to the end, so a hard mid-sentence cut in the material
 * became a hard mid-sentence cut in the published story.
 */
export const ARTICLE_TEXT_LIMIT = 14000;

/**
 * Trims text to `limit` without ever cutting a word in half.
 *
 * Preference order: paragraph break, then sentence end, then word boundary. A
 * story that stops at "…Hacienda no brindó aut" is worse than one that stops a
 * paragraph earlier, because the model imitates whatever it is given.
 */
export const trimAtBoundary = (text: string, limit: number): string => {
  if (text.length <= limit) return text;
  const window = text.slice(0, limit);

  // Keep at least 60% of the budget, otherwise an early break would throw away
  // most of the article to honour a nicer boundary.
  const floor = Math.floor(limit * 0.6);

  const paragraph = window.lastIndexOf("\n\n");
  if (paragraph >= floor) return window.slice(0, paragraph).trimEnd();

  const sentence = Math.max(
    window.lastIndexOf(". "),
    window.lastIndexOf(".\n"),
    window.lastIndexOf("? "),
    window.lastIndexOf("! ")
  );
  if (sentence >= floor) return window.slice(0, sentence + 1).trimEnd();

  const word = window.lastIndexOf(" ");
  return (word > 0 ? window.slice(0, word) : window).trimEnd();
};

/** Simultaneous downloads. Modest, to stay a polite reader of news sites. */
const CONCURRENCY = 4;

/** Hard timeout per article. A slow outlet must not stall the whole round. */
const FETCH_TIMEOUT_MS = 12000;

/**
 * Boilerplate a scraped news page carries around the story: cookie notices,
 * newsletter pitches, "read also" rails. Dropped so the writer follows the
 * article and not the furniture around it.
 */
const NOISE_PATTERNS = [
  /aceptar (todas las )?cookies/i,
  /pol[ií]tica de (cookies|privacidad)/i,
  /suscr[ií]base (a|al)/i,
  /rec[ií]ba? (nuestras|las) noticias/i,
  /lea (tambi[eé]n|adem[aá]s)/i,
  /le[ée]r m[aá]s/i,
  /compart(ir|a) en/i,
  /s[ií]ganos en/i,
  /todos los derechos reservados/i,
  // Site footer: copyright line, credits, contact and newsletter blocks. Left in
  // place they became the closing paragraphs of a note.
  /©\s*\d{4}/,
  /derechos reservados/i,
  /hecho por /i,
  /email\s*(&#160;)?\s*protected/i,
  /suscripciones\s*:/i,
  /^(?:email|correo|tel[eé]fono|contacto|direcci[oó]n)\s*:/i,
  /(?:copyright|all rights reserved)/i,
];

const isNoise = (line: string): boolean =>
  NOISE_PATTERNS.some(pattern => pattern.test(line));

/**
 * Headings that open the "more stories" rail news sites append below an article.
 * Everything from there on belongs to other stories.
 */
const RELATED_RAIL_PATTERNS = [
  /^(?:noticias?|notas?|art[ií]culos?|historias?)\s+(?:relacionad[oa]s?|recientes|similares)/i,
  /^(?:m[aá]s|otras)\s+(?:noticias|notas|informaci[oó]n|art[ií]culos)/i,
  /^(?:lo m[aá]s le[ií]do|tambi[eé]n te puede interesar|te puede interesar)/i,
  /^(?:related|more)\s+(?:stories|news|articles)/i,
  /^(?:[uú]ltimas noticias|destacados|recomendados)/i,
  // Rail entries themselves: opinion kickers, photo-gallery markers and the
  // membership pitch that closes crhoy.com pages.
  /^OPINI[OÓ]N\s/,
  /^\(?(?:fotos?|videos?|en vivo)\)?\s/i,
  /^active su membres[ií]a/i,
  /^(?:trece\s+)?noticias\s+nacionales\s+mundo/i,
];

/**
 * Cuts the text where the article ends and the site's own promotional rail
 * begins.
 *
 * A scraped page carries the headlines and standfirsts of a dozen unrelated
 * stories after the body. Handed to a writer told to follow the source to the
 * end, that rail becomes extra paragraphs about other events — one extraction
 * ended with the Ngäbe-Buglé coffee farms and a campus photo caption inside a
 * story about treasury investments.
 *
 * Detection without per-site rules: an explicit heading ("Noticias
 * relacionadas", "Lo más leído"…) when the site prints one, otherwise the
 * structural signature of the rail — a contiguous tail where most lines are
 * unpunctuated headlines.
 *
 * The subtlety that matters: a story's own section subheadings ("Arreglo de pago:
 * $7 millones el primer tracto") are unpunctuated too. What separates them from a
 * rail is density — a subheading sits alone between long prose paragraphs, while
 * rail entries come one after another. So the cut is only made when the tail is
 * at least half headlines and the article keeps at least half of its lines.
 */
export const dropRelatedRail = (lines: string[]): string[] => {
  /**
   * A headline: short, and either unpunctuated or ending only because of an
   * abbreviation. "Heredera de Pecho de Rata se reunió con exagente de la DEA y
   * exfiscal de EE. UU." is a rail entry despite its final period, so a trailing
   * period preceded by an uppercase abbreviation does not count as prose.
   */
  const isHeadline = (line: string): boolean => {
    const text = line.trim();
    if (text.length >= 160) return false;
    if (!/[.!?…][")»]?$/.test(text)) return true;
    // Ends in an abbreviation such as "EE. UU.", "S. A.", "Dr." — still a title.
    return /(?:^|[\s(])(?:[A-ZÁÉÍÓÚÑ]{1,3}\.){1,3}\s*$/.test(text);
  };

  // Earliest explicit rail marker past the article's own header wins: everything
  // from there down belongs to other stories.
  const marker = lines.findIndex(
    (line, index) =>
      index >= MIN_ARTICLE_LINES &&
      RELATED_RAIL_PATTERNS.some(pattern => pattern.test(line))
  );
  if (marker >= 0) {
    // Rail entries above the marker belong to the rail too, so keep walking back
    // over consecutive headlines instead of cutting exactly at the marker: an
    // "OPINIÓN …" block is usually preceded by three or four plain headlines.
    let start = marker;
    while (start > MIN_ARTICLE_LINES && isHeadline(lines[start - 1])) start -= 1;
    return lines.slice(0, start);
  }

  // Site furniture at the very bottom (photo captions, newsletter address,
  // copyright) is dropped first, so the structural tests below see the real end
  // of the content instead of stopping at a footer line.
  let end = lines.length;
  while (
    end > MIN_ARTICLE_LINES &&
    (isHeadline(lines[end - 1]) ||
      isNoise(lines[end - 1]) ||
      RELATED_RAIL_PATTERNS.some(p => p.test(lines[end - 1])))
  ) {
    end -= 1;
  }
  const trimmed = end < lines.length ? lines.slice(0, end) : lines;

  // Re-run the shape tests on the trimmed text: with the footer gone, a rail of
  // headline+standfirst pairs now ends exactly at the last line.
  const rail = findRailStart(trimmed, isHeadline);
  if (rail >= 0) return trimmed.slice(0, rail);
  return trimmed;
};

/**
 * Index where a "more stories" rail starts, or -1 when the text has none.
 *
 * Two shapes are recognised: a dense run of headlines, and the alternating
 * headline/standfirst pairs some outlets use. Both must extend to the end of the
 * text, which is why the caller strips trailing furniture first.
 */
const findRailStart = (
  lines: string[],
  isHeadline: (line: string) => boolean
): number => {
  // No explicit heading. Consider every candidate cut point in the second half
  // of the text and keep the earliest one whose tail still looks like a rail:
  // at least three headlines and at least half of the tail being headlines.
  const half = Math.max(MIN_ARTICLE_LINES, Math.ceil(lines.length / 2));
  for (let start = half; start < lines.length - 2; start += 1) {
    if (!isHeadline(lines[start])) continue;
    const tail = lines.slice(start);
    const headlines = tail.filter(isHeadline).length;
    if (headlines >= 3 && headlines * 2 >= tail.length) {
      return start;
    }
  }

  // Last shape: a rail of headline + standfirst pairs. semanariouniversidad
  // renders each related story as a title (no final period) followed by a
  // one-sentence summary (with one), so headlines are only a third of the tail
  // and the density test above never fires. The signature here is the strict
  // alternation: three or more consecutive pairs.
  for (let start = MIN_ARTICLE_LINES; start < lines.length - 5; start += 1) {
    if (!isHeadline(lines[start])) continue;
    let pairs = 0;
    let index = start;
    while (
      index + 1 < lines.length &&
      isHeadline(lines[index]) &&
      !isHeadline(lines[index + 1])
    ) {
      pairs += 1;
      index += 2;
    }
    // The run must reach the end of the (already de-furnished) text, otherwise it
    // is prose that merely happens to alternate.
    if (pairs >= 3 && index >= lines.length - 1) return start;
  }

  return -1;
};

/**
 * Lines at the top of a page that are never the start of the "more stories"
 * rail: kicker, headline, byline, photo caption. Protects the article from being
 * deleted by its own header.
 */
const MIN_ARTICLE_LINES = 6;

/** Comparable form of a line: no accents, no punctuation, single spaces. */
const normalizeLine = (line: string): string =>
  line
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Drops the page-title lines scraped pages open with.
 *
 * A news page's text usually starts with `Headline | Outlet` and then repeats
 * the headline as the on-page H1, so the writer would see the same sentence two
 * or three times before the story begins. Only the first few lines are examined,
 * so a legitimate paragraph that happens to echo the headline later stays.
 */
export const stripLeadingTitle = (lines: string[], title: string): string[] => {
  const target = normalizeLine(title);
  if (!target) return lines;
  const working = [...lines];

  // Some outlets render the headline twice inside the same text node, so the
  // scraped first line reads "Headline Headline" with no separator.
  if (working.length > 0) {
    const first = normalizeLine(working[0]);
    if (first === `${target} ${target}` || first === target + target) {
      working.shift();
      return working;
    }
  }

  let start = 0;
  while (start < working.length && start < 3) {
    const candidate = normalizeLine(working[start]);
    // `Headline | Outlet` still starts with the headline, hence the prefix test.
    const isTitleLine =
      candidate === target ||
      (candidate.startsWith(target) && candidate.length < target.length + 40);
    if (!isTitleLine) break;
    start += 1;
  }
  return working.slice(start);
};

/**
 * Keeps the paragraph-like lines of a scraped page.
 *
 * Navigation and widget labels are short; article paragraphs are not. A 40
 * character floor separates the two without needing per-site rules.
 */
export const cleanArticleText = (
  raw: string,
  title = "",
  limit: number = ARTICLE_TEXT_LIMIT
): string => {
  const lines = stripLeadingTitle(
    raw
      .split(/\n+/)
      .map(line => line.trim())
      .filter(Boolean),
    title
  )
    .filter(line => line.length >= 40 && !isNoise(line));

  // De-duplicate: scraped pages often repeat the lede in a summary block.
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const line of lines) {
    const key = line.slice(0, 80).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(line);
  }
  // Anything after the article proper belongs to other stories.
  return trimAtBoundary(dropRelatedRail(kept).join("\n\n"), limit);
};

/**
 * Reads one article. Returns the item unchanged when the page is unreachable or
 * yields less text than the feed summary already provides.
 */
export async function enrichItem(item: FeedItem): Promise<EnrichedFeedItem> {
  const link = (item.link ?? "").trim();
  if (!link) return item;

  try {
    const page = await fetchPage(link, FETCH_TIMEOUT_MS);
    if (!page) return item;
    const title = page.title || item.title;
    const text = cleanArticleText(page.text ?? "", title);
    // Only an improvement counts. A cookie wall that yields two sentences is
    // worse material than the summary the feed already handed us.
    if (text.length <= (item.summary ?? "").length) return item;
    // Whether the cap bit is decided by re-cleaning without a limit: if the
    // untrimmed text is longer, the writer is being handed a partial article and
    // must be told so.
    const untrimmed = cleanArticleText(page.text ?? "", title, Infinity);
    return {
      ...item,
      fullText: text,
      fullTextComplete: untrimmed.length <= text.length,
    };
  } catch {
    return item;
  }
}

/**
 * Reads the articles of the given items with bounded concurrency, preserving
 * input order so `sourceIndex` in the model's answer keeps pointing at the same
 * story.
 */
export async function enrichItemsWithFullText(
  items: FeedItem[],
  limit = items.length
): Promise<EnrichedFeedItem[]> {
  const target = Math.max(0, Math.min(limit, items.length));
  const result: EnrichedFeedItem[] = [...items];
  let cursor = 0;

  const worker = async () => {
    for (;;) {
      const index = cursor++;
      if (index >= target) return;
      result[index] = await enrichItem(items[index]);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, target) }, () => worker())
  );
  return result;
}
