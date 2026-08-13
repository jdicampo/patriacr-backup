/** Diagnostic only: shows which Technology items yield a readable article. */
import { collectFreshItems } from "../server/newsFeeds";
import { enrichItemsWithFullText } from "../server/feedArticle";

const items = await collectFreshItems("tecnologia", 24);
console.log("items:", items.length);
const material = await enrichItemsWithFullText(items, items.length);
for (const item of material) {
  const chars = item.fullText ? item.fullText.length : 0;
  const row = item as unknown as Record<string, unknown>;
  const outlet = String(row.sourceName ?? row.source ?? row.link ?? "?");
  console.log(
    String(chars).padStart(6),
    "|",
    outlet.slice(0, 40).padEnd(40),
    "|",
    String(item.title).slice(0, 58)
  );
}
process.exit(0);
