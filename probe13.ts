import { SECTION_KEYS } from "./shared/sections";
import { collectFreshItems, sourcesForSection, sectionsWithoutPriorityFeeds } from "./server/newsFeeds";

const run = async () => {
  console.log("Secciones sin feed prioritario:", sectionsWithoutPriorityFeeds());
  for (const s of SECTION_KEYS) {
    const p = sourcesForSection(s, "priority").length;
    const b = sourcesForSection(s, "backup").length;
    const items = await collectFreshItems(s, 24, 6);
    console.log(`\n=== ${s} (prio:${p} backup:${b}) -> ${items.length} items`);
    for (const it of items) {
      const age = ((Date.now() - it.publishedAt) / 3600000).toFixed(1);
      console.log(`  [${it.domain}] ${age}h  ${it.title.slice(0, 78)}`);
      console.log(`     ${it.link.slice(0, 110)}`);
    }
  }
};
run().then(() => process.exit(0));
