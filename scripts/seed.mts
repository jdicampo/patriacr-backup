/**
 * One-off seed: fills the site with the first edition so the portal is not
 * empty on delivery. Drafts are auto-approved here (published + rating) so the
 * homepage has content; day-to-day runs stay `pending` for editorial review.
 */
import "dotenv/config";
import { SECTION_KEYS, type SectionKey } from "../shared/sections";
import { runNewsroomForSection } from "../server/newsroom";
import { getDb } from "../server/db";
import { articles } from "../drizzle/schema";
import { eq } from "drizzle-orm";

const only = process.argv[2] as SectionKey | undefined;
const targets = only ? [only] : [...SECTION_KEYS];

for (const section of targets) {
  const started = Date.now();
  const result = await runNewsroomForSection(section, "manual", 3, [], true);
  const secs = Math.round((Date.now() - started) / 1000);
  console.log(
    `[seed] ${section}: created=${result.created} in ${secs}s${result.error ? ` error=${result.error}` : ""}`
  );
}

// Publish the seeded batch so the public site has an opening edition.
const db = await getDb();
if (db) {
  await db
    .update(articles)
    .set({ status: "published", publishedAt: new Date() })
    .where(eq(articles.status, "pending"));
  console.log("[seed] pending drafts promoted to published");
}

process.exit(0);
