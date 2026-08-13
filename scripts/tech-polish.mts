/**
 * Applies the manual OpenAI editorial pass to the two Technology notes and
 * generates their cover, at the editor's request. Nothing is published: the
 * notes stay `pending`, so approving them is still the editor's decision.
 */
import {
  generateCoverWithOpenAi,
  improveArticleWithOpenAi,
} from "../server/openaiEditorial";
import { getArticleById, updateArticle } from "../server/newsroomDb";

const ids = process.argv.slice(2).map(Number);
if (ids.length === 0) throw new Error("Pass at least one article id.");

for (const id of ids) {
  const article = await getArticleById(id);
  if (!article) {
    console.log(`#${id}: not found`);
    continue;
  }
  console.log(`\n=== #${article.numeroNota} ${article.title}`);

  const improved = await improveArticleWithOpenAi({
    title: article.title,
    description: article.description,
    body: article.body,
    sourceUrl: article.sourceUrl,
  });
  console.log("  verificación:", improved.verificationStatus, "|", improved.verificationNote);
  console.log("  cambios:", improved.summary);

  const cover = await generateCoverWithOpenAi({
    title: improved.title,
    description: improved.description,
    body: improved.body,
  });

  await updateArticle(id, {
    title: improved.title,
    description: improved.description,
    body: improved.body,
    socialCopy: improved.socialPost,
    imageUrl: cover.url,
    imageSource: "generated",
  });
  console.log("  portada:", cover.url);
  console.log("  post:", improved.socialPost.replace(/\n/g, " | ").slice(0, 160));
}
process.exit(0);
