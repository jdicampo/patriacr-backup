/**
 * Repopulates the site after the unsourced purge.
 *
 * Runs the newsroom repeatedly across all sections. Every story it creates has
 * to come from a real ingested headline with a resolvable origin link, so this
 * only produces as much as the feeds actually offer — if a section has nothing
 * fresh, it stays empty instead of being filled with invented copy.
 *
 *   npx tsx scripts/repopulate.mts [--rounds 4] [--per-section 3] [--no-images]
 */
import "dotenv/config";
import { SECTION_KEYS } from "../shared/sections";
import { runNewsroom } from "../server/newsroom";

const argOf = (name: string, fallback: number): number => {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = Number(process.argv[index + 1]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const rounds = argOf("rounds", 4);
const perSection = argOf("per-section", 3);
const withImages = !process.argv.includes("--no-images");

const main = async () => {
  console.log(
    `Repoblado: ${rounds} tandas x ${perSection} notas x ${SECTION_KEYS.length} secciones (imagenes: ${withImages ? "si" : "no"})`
  );

  let created = 0;
  let published = 0;
  let held = 0;

  for (let round = 1; round <= rounds; round += 1) {
    console.log(`\n--- Tanda ${round}/${rounds} ---`);
    const result = await runNewsroom({
      slot: "manual",
      perSection,
      withImages,
      autoPublish: true,
    });

    created += result.created;
    published += result.published;
    held += result.held;

    for (const section of result.results) {
      const detail = section.skipped
        ? `omitida (${section.skipped})`
        : `creadas ${section.created}, publicadas ${section.published}, retenidas ${section.held}`;
      console.log(`  ${section.section.padEnd(16)} ${detail}`);
    }
  }

  console.log(
    `\nTotal: ${created} creadas | ${published} publicadas | ${held} retenidas`
  );
};

main()
  .then(() => process.exit(0))
  .catch(error => {
    console.error("Repoblado fallido:", error);
    process.exit(1);
  });
