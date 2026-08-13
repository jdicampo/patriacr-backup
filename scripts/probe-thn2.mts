/** Diagnostic only: where do Hacker News items get dropped? */
import { PRIORITY_FEED_SOURCES, fetchFeed, isBestSection } from "../server/newsFeeds";
const src = PRIORITY_FEED_SOURCES.find(f => f.domain === "thehackernews.com")!;
const items = await fetchFeed(src);
const now = Date.now();
console.log("total:", items.length);
for (const it of items.slice(0, 8)) {
  const ageH = ((now - it.publishedAt) / 3_600_000).toFixed(1);
  console.log(
    ageH.padStart(7) + "h",
    isBestSection(it, "tecnologia") ? "ok " : "NO ",
    String(it.title).slice(0, 62)
  );
}
process.exit(0);
