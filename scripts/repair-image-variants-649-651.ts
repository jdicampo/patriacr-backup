import { inArray } from "drizzle-orm";
import { articles } from "../drizzle/schema";
import { getDb } from "../server/db";
import { createArticleImageVariantsFromUrl } from "../server/imageVariants";

const noteNumbers = [649, 650, 651];

const db = await getDb();
if (!db) throw new Error("La base de datos no está disponible.");

const rows = await db
  .select()
  .from(articles)
  .where(inArray(articles.numeroNota, noteNumbers));

for (const numeroNota of noteNumbers) {
  const article = rows.find((row) => row.numeroNota === numeroNota);
  if (!article?.imageUrl) throw new Error(`La nota ${numeroNota} no tiene portada original.`);
  const variants = await createArticleImageVariantsFromUrl(
    article.imageUrl,
    article.numeroNota ?? article.id
  );
  await db.update(articles).set(variants).where(inArray(articles.id, [article.id]));
  console.log(`Variantes reparadas para la nota ${numeroNota}.`);
}
