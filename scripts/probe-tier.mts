/** Diagnostic only: what does the priority tier return for Technology? */
import { collectFreshItems } from "../server/newsFeeds";
const items = await collectFreshItems("tecnologia", 24, 30);
console.log("returned:", items.length);
for (const it of items) {
  console.log(String(it.link).slice(8, 48).padEnd(40), "|", String(it.title).slice(0, 55));
}
process.exit(0);
