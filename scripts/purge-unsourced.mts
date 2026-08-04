/**
 * Purga las notas que no corresponden a un articulo real.
 *
 * Contexto: antes de la Ronda 12 el motor de redaccion no leia medios; le pedia
 * al modelo que escribiera "de memoria" y que firmara con un dominio plausible.
 * Esas notas quedaron en la base con `sourceUrl` NULL y un `sourceName`
 * inventado, atribuyendo a medios reales textos que nunca publicaron.
 *
 * El script respalda cada fila a JSON y luego la elimina. Sin `--apply` solo
 * informa lo que haria.
 *
 *   npx tsx scripts/purge-unsourced.mts            # simulacion
 *   npx tsx scripts/purge-unsourced.mts --apply    # ejecuta el borrado
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { isNull, sql } from "drizzle-orm";
import { articles } from "../drizzle/schema";
import { getDb } from "../server/db";

const apply = process.argv.includes("--apply");
const db = await getDb();

const doomed = await db
  .select()
  .from(articles)
  .where(isNull(articles.sourceUrl))
  .orderBy(sql`${articles.id} asc`);

if (doomed.length === 0) {
  console.log("No hay notas sin sourceUrl. Nada que purgar.");
  process.exit(0);
}

const bySection = new Map<string, number>();
const bySourceName = new Map<string, number>();
for (const row of doomed) {
  bySection.set(row.section, (bySection.get(row.section) ?? 0) + 1);
  const credited = row.sourceName ?? "(sin fuente)";
  bySourceName.set(credited, (bySourceName.get(credited) ?? 0) + 1);
}

console.log(`Notas sin origen verificable: ${doomed.length}`);
console.log("\nPor seccion:");
for (const [section, count] of [...bySection].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${section.padEnd(18)} ${count}`);
}
console.log("\nMedios a los que se les atribuyo texto que no publicaron:");
for (const [name, count] of [...bySourceName].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${name.padEnd(28)} ${count}`);
}

const backupPath = resolve(
  import.meta.dirname,
  `../backups/unsourced-articles-${new Date().toISOString().slice(0, 10)}.json`,
);
mkdirSync(dirname(backupPath), { recursive: true });
writeFileSync(
  backupPath,
  JSON.stringify(
    {
      purgedAt: new Date().toISOString(),
      reason:
        "Notas escritas por el modelo sin leer ningun medio real; sourceName inventado.",
      count: doomed.length,
      rows: doomed,
    },
    null,
    2,
  ),
  "utf8",
);
console.log(`\nRespaldo escrito en ${backupPath}`);

if (!apply) {
  console.log("\nSimulacion. Ejecute con --apply para borrar de verdad.");
  process.exit(0);
}

const result = await db.delete(articles).where(isNull(articles.sourceUrl));
console.log(`\nEliminadas. Filas afectadas: ${JSON.stringify(result)}`);

const [remaining] = await db
  .select({
    total: sql<number>`count(*)`,
    unsourced: sql<number>`sum(case when ${articles.sourceUrl} is null then 1 else 0 end)`,
  })
  .from(articles);
console.log(
  `Estado final: ${remaining?.total ?? 0} notas en la base, ${remaining?.unsourced ?? 0} sin origen.`,
);
process.exit(0);
