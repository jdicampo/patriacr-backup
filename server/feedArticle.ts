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
};

/** Per-article cap. Keeps a dozen articles inside the model's context window. */
export const ARTICLE_TEXT_LIMIT = 6000;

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
];

const isNoise = (line: string): boolean =>
  NOISE_PATTERNS.some(pattern => pattern.test(line));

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
export const cleanArticleText = (raw: string, title = ""): string => {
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
  return kept.join("\n\n").slice(0, ARTICLE_TEXT_LIMIT);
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
    const text = cleanArticleText(page.text ?? "", page.title || item.title);
    // Only an improvement counts. A cookie wall that yields two sentences is
    // worse material than the summary the feed already handed us.
    if (text.length <= (item.summary ?? "").length) return item;
    return { ...item, fullText: text };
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
