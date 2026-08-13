/** Diagnostic only: verifies that a Hacker News article can be read in full. */
import { enrichItemsWithFullText } from "../server/feedArticle";
const links = [
  "https://thehackernews.com/2026/08/lazarus-exploits-windows-zero-day-to.html",
  "https://thehackernews.com/2026/08/737-chrome-vpn-extensions-caught.html",
  "https://thehackernews.com/2026/08/openai-anthropic-google-api-flaw-let.html",
];
const items = links.map(link => ({
  title: link.split("/").pop() ?? link,
  link,
  summary: "",
  publishedAt: new Date(),
  sourceName: "thehackernews.com",
})) as never[];
const out = await enrichItemsWithFullText(items, items.length);
for (const it of out) console.log(String(it.fullText?.length ?? 0).padStart(6), it.link);
process.exit(0);
