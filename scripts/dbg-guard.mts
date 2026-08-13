/** Diagnostic only: which named term does the guard consider new? */
import { getArticleById } from "../server/newsroomDb";
import { improveArticleWithOpenAi } from "../server/openaiEditorial";
const a = (await getArticleById(11970001))!;
const orig = { title: a.title, description: a.description, body: a.body };
try {
  await improveArticleWithOpenAi({ ...orig, sourceUrl: a.sourceUrl });
  console.log("aceptada");
} catch (err) {
  console.log("rechazo:", (err as Error).message);
}
process.exit(0);
