/**
 * Rebuilds cover images for published articles under the "no invented faces"
 * policy: a freely licensed real photograph when the story is about real
 * people, otherwise faceless context artwork.
 *
 *   npx tsx scripts/backfill-images.mts            # only articles missing a cover
 *   npx tsx scripts/backfill-images.mts --all      # re-do every published cover
 */
import "dotenv/config";
import { eq, isNull, or, sql } from "drizzle-orm";
import { articles } from "../drizzle/schema";
import { getDb } from "../server/db";
import { renderCoverImage } from "../server/newsroom";
import type { SectionKey } from "../shared/sections";

const redoAll = process.argv.includes("--all");

const db = await getDb();
if (!db) {
  console.error("[backfill] no database connection");
  process.exit(1);
}

/**
 * Heuristic name extraction for existing rows (the `people` field only exists
 * on drafts written after the policy change). Matches sequences of capitalised
 * words, then drops the ones that are clearly institutions or places.
 */
const NOT_A_PERSON =
  /^(Costa Rica|San Jos|Estados Unidos|El Salvador|Am[eé]rica|Banco|Gobierno|Ministerio|Asamblea|Corte|Sala|Poder|Contralor|Caja|Universidad|Instituto|Consejo|Municipalidad|Fuerza|Polic|Organismo|Naciones|Uni[oó]n|Partido|Frente|Liberaci|Selecci|Liga|Deportiva|Club|Estadio|Aeropuerto|Hospital|Cruz|Nueva|Nuevo|Gran|Casa|Alto|Valle|Puerto|Zona|Barrio|Cantón|Provincia|Reuters|Bloomberg|Wall Street|Naci[oó]n|Diario|Extra|Semanario|Teletica|Repretel|Monumbo|El Mundo|La Rep|Delfino|Observador|CRHoy|AyA|ICE|INS|MOPT|MEP|CCSS|TSE|OIJ|PANI|IMAS|INA|UCR|UNA|TEC|UNED)/i;

function guessPeople(text: string): string[] {
  const found = new Map<string, number>();
  const pattern =
    /\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,})(?:\s+(?:de|del|la|los)?\s*[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}){1,3}\b/g;
  for (const match of text.matchAll(pattern)) {
    const name = match[0].trim();
    if (NOT_A_PERSON.test(name)) continue;
    if (name.split(/\s+/).length < 2) continue;
    found.set(name, (found.get(name) ?? 0) + 1);
  }
  return [...found.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([name]) => name);
}

const rows = await db
  .select({
    id: articles.id,
    title: articles.title,
    section: articles.section,
    imagePrompt: articles.imagePrompt,
    description: articles.description,
    imageUrl: articles.imageUrl,
    imageSource: articles.imageSource,
  })
  .from(articles)
  .where(
    redoAll
      ? sql`1 = 1`
      : or(isNull(articles.imageUrl), eq(articles.imageUrl, ""))
  );

const pending = redoAll
  ? rows.filter((r) => r.imageSource !== "free-photo")
  : rows;

console.log(
  `[backfill] ${pending.length} articles to process (redoAll=${redoAll})`
);

let freePhotos = 0;
let generated = 0;
let failed = 0;

for (const row of pending) {
  const people = guessPeople(`${row.title} ${row.description ?? ""}`);
  const prompt = row.imagePrompt?.trim() || row.description || row.title;
  const cover = await renderCoverImage(
    { imagePrompt: prompt, title: row.title, people } as never,
    row.section as SectionKey
  );
  if (!cover) {
    failed += 1;
    console.warn(`[backfill] failed: ${row.title}`);
    continue;
  }
  await db
    .update(articles)
    .set({
      imageUrl: cover.url,
      imageSource: cover.provenance,
      imageCredit: cover.credit ?? null,
      imageLicense: cover.license ?? null,
      imageSourceUrl: cover.sourcePage ?? null,
    })
    .where(eq(articles.id, row.id));
  if (cover.provenance === "free-photo") {
    freePhotos += 1;
    console.log(`[backfill] FOTO LIBRE (${people.join(", ")}): ${row.title}`);
  } else {
    generated += 1;
    console.log(`[backfill] contexto sin rostros: ${row.title}`);
  }
}

console.log(
  `[backfill] done — fotos libres: ${freePhotos}, contexto generado: ${generated}, fallidas: ${failed}`
);
process.exit(0);
