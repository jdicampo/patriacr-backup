import { fetchPage } from "./server/sourceIngest";
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const URL = "https://www.forbes.com/sites/jonmarkman/2026/08/05/nvidia-open-sourced-cufile-a-new-era-for-gpu-driven-storage/";
const run = async () => {
  const page = await fetchPage(URL, 15000);
  if (!page) return;
  const title = page.title ?? "";
  console.log("title crudo:", JSON.stringify(title));
  console.log("title norm :", JSON.stringify(norm(title)));
  const lines = (page.text ?? "").split(/\n+/).map(l => l.trim()).filter(Boolean);
  console.log("lineas crudas:", lines.length, "| horizonte(1/3):", Math.max(8, Math.ceil(lines.length/3)));
  lines.forEach((l, i) => {
    const c = norm(l);
    if (c.startsWith(norm(title).slice(0, 25))) console.log(`  coincide en [${i}] len=${c.length} target=${norm(title).length}:`, l.slice(0, 100));
  });
};
run().catch(e => console.error("ERR", e)).finally(() => process.exit(0));
