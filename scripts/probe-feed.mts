/** Diagnostic only: shows what each Technology feed returns before scoring. */
import { PRIORITY_FEED_SOURCES, BACKUP_FEED_SOURCES, fetchFeed } from "../server/newsFeeds";
const all = [...PRIORITY_FEED_SOURCES, ...(BACKUP_FEED_SOURCES ?? [])].filter(f =>
  f.sections.includes("tecnologia")
);
for (const f of all) {
  try {
    const items = await fetchFeed(f);
    console.log(String(items.length).padStart(4), f.domain, f.url.slice(0, 60));
    for (const it of items.slice(0, 2)) console.log("        -", String(it.title).slice(0, 70));
  } catch (err) {
    console.log("  ERR", f.domain, (err as Error).message.slice(0, 60));
  }
}
process.exit(0);
