/**
 * One-off harness: publishes a single story to Facebook using the exact same
 * project modules the scheduler will use, so the test validates the real path.
 */
import "dotenv/config";
import { getPublishableArticle } from "../server/socialDb";
import { publishArticleToNetwork, readSocialSettings, buildArticleUrl } from "../server/socialQueue";
import { getConfigMap } from "../server/newsroomDb";
import { probeMetaCredentials } from "../server/socialMeta";

const articleId = Number(process.argv[2]);
if (!Number.isFinite(articleId)) {
  console.error("uso: tsx scripts/test-publish.mts <articleId>");
  process.exit(1);
}

const probe = await probeMetaCredentials();
console.log("credenciales:", JSON.stringify(probe, null, 2));
if (!probe.facebookReady) {
  console.error("Facebook no está listo, se aborta.");
  process.exit(1);
}

const config = await getConfigMap();
const settings = readSocialSettings(config);
console.log("ajustes:", JSON.stringify(settings, null, 2));

const article = await getPublishableArticle(articleId);
if (!article) {
  console.error("nota no encontrada");
  process.exit(1);
}
console.log("nota:", article.id, article.title);
console.log("enlace:", buildArticleUrl(settings.siteUrl, article.slug));

const result = await publishArticleToNetwork({
  article,
  network: "facebook",
  phase: "manual",
  settings,
});
console.log("RESULTADO:", JSON.stringify(result, null, 2));
process.exit(0);
