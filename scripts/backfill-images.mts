/**
 * Regenerates cover images for published articles that ended up without one
 * (image generation is non-fatal during a newsroom run, so gaps can appear).
 * Run sequentially to stay well under rate limits:
 *   npx tsx scripts/backfill-images.mts
 */
import "dotenv/config";
import { and, eq, isNull, or } from "drizzle-orm";
import { articles } from "../drizzle/schema";
import { getDb } from "../server/db";
import { renderCoverImage } from "../server/newsroom";
import type { SectionKey } from "../shared/sections";

const db = await getDb();
if (!db) {
  console.error("[backfill] no database connection");
  process.exit(1);
}

const pending = await db
  .select({
    id: articles.id,
    title: articles.title,
    section: articles.section,
    imagePrompt: articles.imagePrompt,
    description: articles.description,
  })
  .from(articles)
  .where(or(isNull(articles.imageUrl), eq(articles.imageUrl, "")));

console.log(`[backfill] ${pending.length} articles without an image`);

let fixed = 0;
for (const row of pending) {
  const prompt = row.imagePrompt?.trim() || row.description || row.title;
  const url = await renderCoverImage(
    { imagePrompt: prompt } as never,
    row.section as SectionKey
  );
  if (!url) {
    console.warn(`[backfill] failed: ${row.title}`);
    continue;
  }
  await db.update(articles).set({ imageUrl: url }).where(eq(articles.id, row.id));
  fixed += 1;
  console.log(`[backfill] ok (${fixed}/${pending.length}): ${row.title}`);
}

console.log(`[backfill] done, ${fixed} images restored`);
process.exit(0);

