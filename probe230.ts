import { fetchPage } from "./server/sourceIngest";
import { cleanArticleText } from "./server/feedArticle";
const URL = "https://www.forbes.com/sites/jonmarkman/2026/08/05/nvidia-open-sourced-cufile-a-new-era-for-gpu-driven-storage/";
const run = async () => {
  const page = await fetchPage(URL, 15000);
  if (!page) return console.log("no se pudo leer la pagina");
  console.log("titulo:", page.title);
  console.log("crudo:", (page.text ?? "").length, "caracteres");
  const clean = cleanArticleText(page.text ?? "", page.title ?? "");
  console.log("limpio:", clean.length, "caracteres");
  console.log("--- material entregado al redactor ---");
  console.log(clean.slice(0, 1200));
};
run().catch(e => console.error("ERR", e)).finally(() => process.exit(0));
