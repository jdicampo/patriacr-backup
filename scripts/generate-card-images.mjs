import sharp from "sharp";
import { and, desc, eq, isNotNull, isNull, or } from "drizzle-orm";
import { getDb } from "../server/db.ts";
import { articles } from "../drizzle/schema.ts";
import { storagePut } from "../server/storage.ts";

const rawLimit = process.argv.find(arg => arg.startsWith("--limit="));
const limit = Math.min(Math.max(Number(rawLimit?.split("=")[1] || 80), 1), 120);
const siteOrigin = process.env.SITE_ORIGIN || "https://patriacr.com";
const refresh = process.argv.includes("--refresh");

function absoluteSource(url) {
  return url.startsWith("http") ? url : new URL(url, siteOrigin).toString();
}

async function makeImageVariants(row) {
  const response = await fetch(absoluteSource(row.imageUrl));
  if (!response.ok) throw new Error(`No se pudo descargar (${response.status})`);

  const original = Buffer.from(await response.arrayBuffer());
  const normalized = sharp(original, { failOn: "none" }).rotate();
  const card = await normalized
    .clone()
    .resize({ width: 640, withoutEnlargement: true })
    .webp({ quality: 76, effort: 5 })
    .toBuffer();
  const hero = await normalized
    .clone()
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 85, effort: 4 })
    .toBuffer();
  const mobile = await normalized
    .clone()
    .resize({ width: 640, withoutEnlargement: true })
    .webp({ quality: 76, effort: 5 })
    .toBuffer();

  const storedCard = await storagePut(
    `portadas/tarjetas/nota-${row.numeroNota || row.id}.webp`,
    card,
    "image/webp",
  );
  const storedHero = await storagePut(
    `portadas/portada-web/nota-${row.numeroNota || row.id}.webp`,
    hero,
    "image/webp",
  );
  const storedMobile = await storagePut(
    `portadas/portada-movil/nota-${row.numeroNota || row.id}.webp`,
    mobile,
    "image/webp",
  );

  return {
    cardUrl: storedCard.url,
    heroUrl: storedHero.url,
    mobileUrl: storedMobile.url,
    originalBytes: original.byteLength,
    optimizedBytes: card.byteLength + hero.byteLength + mobile.byteLength,
  };
}

async function main() {
  const db = await getDb();
  if (!db) throw new Error("No hay conexión a la base de datos.");

  const rows = await db
    .select({ id: articles.id, numeroNota: articles.numeroNota, imageUrl: articles.imageUrl })
    .from(articles)
    .where(
      and(
        eq(articles.status, "published"),
        isNotNull(articles.imageUrl),
        refresh ? undefined : or(isNull(articles.imageCardUrl), isNull(articles.imageHeroUrl), isNull(articles.imageMobileUrl)),
      ),
    )
    .orderBy(desc(articles.publishedAt), desc(articles.createdAt))
    .limit(limit);

  let converted = 0;
  let savedOriginal = 0;
  let savedOptimized = 0;
  const failures = [];

  for (const row of rows) {
    if (!row.imageUrl) continue;
    try {
      const result = await makeImageVariants(row);
      await db
        .update(articles)
        .set({
          imageCardUrl: result.cardUrl,
          imageHeroUrl: result.heroUrl,
          imageMobileUrl: result.mobileUrl,
        })
        .where(eq(articles.id, row.id));
      converted += 1;
      savedOriginal += result.originalBytes;
      savedOptimized += result.optimizedBytes;
      console.log(`OK nota ${row.numeroNota || row.id}: ${(result.originalBytes / 1024).toFixed(0)} KiB → ${(result.optimizedBytes / 1024).toFixed(0)} KiB`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ id: row.id, numeroNota: row.numeroNota, message });
      console.warn(`ERROR nota ${row.numeroNota || row.id}: ${message}`);
    }
  }

  console.log(JSON.stringify({ converted, attempted: rows.length, failures, originalBytes: savedOriginal, optimizedBytes: savedOptimized }));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
