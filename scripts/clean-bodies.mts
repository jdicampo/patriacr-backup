/**
 * One-off cleanup for articles created before the originality rules landed:
 *  1. Detects the outlet mentioned in the body (or a trailing "Fuente:" line)
 *     and stores it in the dedicated `sourceName` column.
 *  2. Strips every outbound link, bare URL and domain mention from the body and
 *     the lede, so PatriaCR never links out to the outlet.
 *
 * Run with:  npx tsx scripts/clean-bodies.mts
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { articles } from "../drizzle/schema";
import { getDb } from "../server/db";
import { sanitizeBody } from "../server/newsroom";
import { normalizeSourceName } from "../shared/sections";

/** Domains that are ours and must never be recorded as an external source. */
const OWN_DOMAINS = ["patriacr.com", "patriacr.manus.space", "cloudlearningcenter.lat"];

const DOMAIN_RE =
  /\b([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.(?:com|net|org|cr|lat|io|co|es|info|news)(?:\.[a-z]{2})?)\b/gi;

/** Picks the most likely source domain mentioned in the original copy. */
const detectSource = (text: string): string => {
  const explicit = text.match(
    /fuente[s]?\s*:\s*\[?\(?\s*([^\s)\]]+)/i
  );
  if (explicit?.[1]) {
    const normalized = normalizeSourceName(explicit[1]);
    if (normalized && !OWN_DOMAINS.includes(normalized)) return normalized;
  }
  const matches = text.match(DOMAIN_RE) ?? [];
  for (const match of matches) {
    const normalized = normalizeSourceName(match);
    if (normalized && !OWN_DOMAINS.includes(normalized)) return normalized;
  }
  return "";
};

const db = await getDb();
if (!db) {
  console.error("[clean] no database connection");
  process.exit(1);
}

const rows = await db
  .select({
    id: articles.id,
    title: articles.title,
    description: articles.description,
    body: articles.body,
    sourceName: articles.sourceName,
  })
  .from(articles);

console.log(`[clean] reviewing ${rows.length} articles`);

let updated = 0;
for (const row of rows) {
  const original = `${row.body}\n${row.description}`;
  const detected = row.sourceName?.trim() || detectSource(original);
  const body = sanitizeBody(row.body);
  const description = sanitizeBody(row.description).slice(0, 800);

  const values: Record<string, string> = {};
  if (body && body !== row.body) values.body = body;
  if (description && description !== row.description)
    values.description = description;
  if (detected && detected !== row.sourceName) values.sourceName = detected;

  if (Object.keys(values).length === 0) continue;

  await db.update(articles).set(values).where(eq(articles.id, row.id));
  updated += 1;
  console.log(
    `[clean] ${row.id} · ${Object.keys(values).join(", ")} · ${row.title.slice(0, 60)}`
  );
}

console.log(`[clean] done, ${updated} articles cleaned`);
process.exit(0);
