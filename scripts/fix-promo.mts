/** Removes the outlet's "follow us" pitch from the two Technology bodies. */
import { getArticleById, updateArticle } from "../server/newsroomDb";
const PATTERNS = [
  /found this article interesting\?/i,
  /\bfollow us on\b/i,
  /\bfor more exclusive content we post\b/i,
];
for (const id of [11970001, 12000001]) {
  const a = await getArticleById(id);
  if (!a) continue;
  const kept = a.body
    .split(/\n{2,}/)
    .filter(p => !PATTERNS.some(re => re.test(p)))
    .join("\n\n")
    .trim();
  if (kept !== a.body) {
    await updateArticle(id, { body: kept });
    console.log(`#${a.numeroNota}: ${a.body.length} -> ${kept.length}`);
  } else {
    console.log(`#${a.numeroNota}: sin cambios`);
  }
}
process.exit(0);
