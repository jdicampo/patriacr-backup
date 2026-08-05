import { eq, desc, isNotNull, and } from "drizzle-orm";
import { articles } from "./drizzle/schema";
import { getDb } from "./server/db";
import { fetchPage } from "./server/sourceIngest";
import { cleanArticleText } from "./server/feedArticle";
const run = async () => {
  const db = await getDb();
  if (!db) return;
  const rows = await db.select({ n: articles.numeroNota, u: articles.sourceUrl, s: articles.sourceName })
    .from(articles).where(isNotNull(articles.sourceUrl)).orderBy(desc(articles.numeroNota)).limit(14);
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.u || seen.has(r.s ?? "")) continue;
    seen.add(r.s ?? "");
    try {
      const page = await fetchPage(r.u, 15000);
      if (!page) { console.log(`#${r.n} ${r.s}: NO LEYO`); continue; }
      const clean = cleanArticleText(page.text ?? "", page.title ?? "");
      console.log(`#${r.n} ${r.s}: ${clean.length} chars`);
      console.log("   inicio:", clean.slice(0, 85).replace(/\n/g, " "));
    } catch (e) { console.log(`#${r.n} ${r.s}: ERR`, e instanceof Error ? e.message.slice(0,60) : e); }
  }
};
run().catch(e => console.error("ERR", e)).finally(() => process.exit(0));
