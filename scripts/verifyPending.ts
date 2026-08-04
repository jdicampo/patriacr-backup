/**
 * One-off backfill: runs the fact-check gate over every article currently
 * sitting in the review queue and publishes the ones that clear it.
 *
 * Run with: pnpm tsx scripts/verifyPending.ts
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { getDb } from "../server/db";
import { articles } from "../drizzle/schema";
import { sectionLabel } from "../shared/sections";
import { verifyDraft } from "../server/factCheck";

const main = async () => {
  const db = await getDb();
  if (!db) throw new Error("Sin conexion a la base de datos");

  const pending = await db
    .select()
    .from(articles)
    .where(eq(articles.status, "pending"));

  console.log(`Notas pendientes: ${pending.length}`);

  let published = 0;
  let held = 0;

  for (const article of pending) {
    const verdict = await verifyDraft({
      title: article.title,
      description: article.description,
      body: article.body,
      section: sectionLabel(article.section),
      sourceName: article.sourceName,
    });

    const note = [
      verdict.reason,
      verdict.problems.length > 0
        ? `Observaciones: ${verdict.problems.join(" | ")}`
        : "",
    ]
      .filter(Boolean)
      .join(" ");

    await db
      .update(articles)
      .set({
        status: verdict.verified ? "published" : "pending",
        publishedAt: verdict.verified
          ? (article.publishedAt ?? new Date())
          : article.publishedAt,
        factChecked: verdict.verified,
        factCheckScore: verdict.confidence,
        factCheckNote: note.slice(0, 1000),
      })
      .where(eq(articles.id, article.id));

    if (verdict.verified) published += 1;
    else held += 1;

    console.log(
      `#${article.numeroNota} [${article.section}] ${
        verdict.verified ? "PUBLICADA" : "RETENIDA"
      } (${verdict.confidence}) — ${verdict.reason}`
    );
  }

  console.log(`\nResumen: ${published} publicadas, ${held} retenidas.`);
  process.exit(0);
};

main().catch(error => {
  console.error(error);
  process.exit(1);
});
