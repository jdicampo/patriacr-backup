import { runNewsroom } from "./server/newsroom";

const run = async () => {
  const res = await runNewsroom({
    slot: "manual",
    sections: ["nacionales", "tecnologia"],
    perSection: 1,
    withImages: false,
    autoPublish: true,
  });
  console.log("created:", res.created, "published:", res.published, "held:", res.held, "skipped:", res.skipped);
  for (const r of res.results) {
    console.log(JSON.stringify(r, null, 2).slice(0, 900));
  }
};
run().then(() => process.exit(0)).catch(e => { console.error("FALLO:", e); process.exit(1); });
