/**
 * End-to-end probe of the screenshot-only flow, using the exact capture the
 * editor reported failing.
 *
 * Uploads the capture through the project's storage helper, runs `ingestSource`
 * with no link, and then the writer, printing what the editor would see.
 *
 * Run: pnpm tsx scripts/probe-e2e.mjs   (needs tsx for the TS imports)
 */

const run = async () => {
  const { readFileSync } = await import("node:fs");
  const { storagePut } = await import("../server/storage.ts");
  const { ingestSource } = await import("../server/sourceIngest.ts");
  const { writeManualDraft } = await import("../server/manualWriter.ts");

  const bytes = readFileSync("/home/ubuntu/upload/maestra.png");
  const put = await storagePut(
    `probe/maestra-${Date.now()}.png`,
    bytes,
    "image/png"
  );
  console.log("subido:", put.url);

  const t0 = Date.now();
  const brief = await ingestSource({ screenshotUrl: put.url });
  console.log(`\n--- ingestSource (${Date.now() - t0}ms) ---`);
  console.log("kind:      ", brief.kind);
  console.log("problem:   ", brief.problem ?? "(ninguno)");
  console.log("warning:   ", brief.warning ?? "(ninguno)");
  console.log("headline:  ", brief.headline);
  console.log("sourceName:", brief.sourceName || "(vacio)");
  console.log("people:    ", JSON.stringify(brief.people));
  console.log("facts len: ", brief.facts.length);
  console.log("facts:     ", brief.facts.slice(0, 600));
  console.log("scene:     ", (brief.scene ?? "(vacia)").slice(0, 300));

  if (brief.problem || !brief.facts) {
    console.log("\nRESULTADO: el flujo aun rechaza la captura.");
    return;
  }

  const t1 = Date.now();
  const draft = await writeManualDraft({
    headline: brief.headline,
    facts: brief.facts,
    sourceName: brief.sourceName,
  });
  console.log(`\n--- writeManualDraft (${Date.now() - t1}ms) ---`);
  console.log(JSON.stringify(draft, null, 2).slice(0, 2000));
  console.log("\nRESULTADO: nota producida desde el pantallazo.");
};

run()
  .then(() => process.exit(0))
  .catch(error => {
    console.error("FALLO:", error);
    process.exit(1);
  });
