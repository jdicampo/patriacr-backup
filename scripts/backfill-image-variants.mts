import { and, desc, isNotNull, isNull, or, eq } from "drizzle-orm";
import { articles } from "../drizzle/schema";
import { getDb } from "../server/db";
import { createArticleImageVariantsFromUrl } from "../server/imageVariants";

// This is intentionally capped at six. Historical reprocessing is no longer
// automatic; editorial repairs apply only to the latest handful of notes.
const parsedLimit = Number(process.argv[2] ?? "6");
const limit = Number.isInteger(parsedLimit)
  ? Math.max(1, Math.min(parsedLimit, 6))
  : 6;

const db = await getDb();
if (!db) throw new Error("No se pudo conectar con la base de datos.");

const pending = await db
  .select({
    id: articles.id,
    numeroNota: articles.numeroNota,
    imageUrl: articles.imageUrl,
  })
  .from(articles)
  .where(
    and(
      isNotNull(articles.imageUrl),
      or(
        isNull(articles.imageCardUrl),
        isNull(articles.imageHeroUrl),
        isNull(articles.imageMobileUrl)
      )
    )
  )
  .orderBy(desc(articles.createdAt))
  .limit(limit);

let repaired = 0;
let failed = 0;

for (const article of pending) {
  const source = article.imageUrl?.trim();
  if (!source) continue;
  try {
    const variants = await createArticleImageVariantsFromUrl(
      source,
      article.numeroNota ?? article.id
    );
    await db.update(articles).set(variants).where(eq(articles.id, article.id));
    repaired += 1;
    console.log(`OK nota ${article.numeroNota ?? article.id}`);
  } catch (error) {
    failed += 1;
    console.error(
      `ERROR nota ${article.numeroNota ?? article.id}:`,
      error instanceof Error ? error.message : error
    );
  }
}

console.log(
  JSON.stringify({ requested: limit, found: pending.length, repaired, failed })
);

// Drizzle keeps its MySQL pool alive after the batch. This is a one-shot repair
// utility, so finish deterministically once all updates have been committed.
process.exit(failed > 0 ? 1 : 0);
