import { runSocialTick } from "./server/socialQueue";
const run = async () => {
  const { results, settings } = await runSocialTick({ networks: ["facebook"] });
  console.log("separacion:", settings.minGapMinutes, "min | tope diario:", settings.maxPerDay, "| activo:", settings.enabled);
  console.log(JSON.stringify(results, null, 1));
};
run().catch(e => console.error("ERR", e)).finally(() => process.exit(0));
