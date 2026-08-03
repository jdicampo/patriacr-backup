/**
 * Read-only audit of the published corpus. Confirms that no article body still
 * carries external links / embedded source credits, that every row has an
 * image, and reports how many rows carry a normalised source credit.
 *
 *   npx tsx scripts/verify-content.mts
 */
import "dotenv/config";
import { sql } from "drizzle-orm";
import { articles } from "../drizzle/schema";
import { getDb } from "../server/db";

const db = await getDb();

const rows = await db
  .select({
    id: articles.id,
    title: articles.title,
    body: articles.body,
    imageUrl: articles.imageUrl,
    sourceName: articles.sourceName,
  })
  .from(articles)
  .orderBy(sql`${articles.id} asc`);

const linkLike = /(https?:\/\/|www\.|\]\()/i;
const domainLike =
  /\b[a-z0-9-]+\.(com|net|org|cr|es|io|co|info|news|tv|lat)(\.[a-z]{2})?\b/i;
const creditLike = /^(fuente|source|con informacion de|lea (la|mas))/im;

const offenders = rows.filter(
  row =>
    linkLike.test(row.body) ||
    domainLike.test(row.body) ||
    creditLike.test(row.body)
);
const noImage = rows.filter(row => !row.imageUrl?.trim());
const withSource = rows.filter(row => Boolean(row.sourceName?.trim()));

console.log(`Notas totales:            ${rows.length}`);
console.log(`Con enlace o dominio:     ${offenders.length}`);
console.log(`Sin imagen:               ${noImage.length}`);
console.log(`Con fuente atribuida:     ${withSource.length}`);

for (const row of offenders.slice(0, 20)) {
  const hit =
    row.body.match(linkLike)?.[0] ??
    row.body.match(domainLike)?.[0] ??
    row.body.match(creditLike)?.[0];
  console.log(`  [${row.id}] ${row.title.slice(0, 70)} -> "${hit}"`);
}
for (const row of noImage.slice(0, 20)) {
  console.log(`  sin imagen [${row.id}] ${row.title.slice(0, 70)}`);
}

process.exit(offenders.length === 0 && noImage.length === 0 ? 0 : 1);
