import { fetchPage } from "./server/sourceIngest";
import { cleanArticleText } from "./server/feedArticle";
const URL = "https://www.forbes.com/sites/jonmarkman/2026/08/05/nvidia-open-sourced-cufile-a-new-era-for-gpu-driven-storage/";
const run = async () => {
  const page = await fetchPage(URL, 15000);
  if (!page) return console.log("no leyo");
  const clean = cleanArticleText(page.text ?? "", page.title ?? "");
  const lines = clean.split("\n\n");
  console.log("total lineas:", lines.length);
  lines.forEach((l, i) => console.log(`[${i}] ${l.slice(0, 110)}`));
};
run().catch(e => console.error("ERR", e)).finally(() => process.exit(0));
