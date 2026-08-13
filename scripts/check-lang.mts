import { getArticleById } from "../server/newsroomDb";
for (const id of [11970001, 12000001]) {
  const a = await getArticleById(id);
  if (!a) continue;
  console.log(`=== #${a.numeroNota}: ${a.title} ===`);
  console.log(a.body.slice(0, 400));
}
process.exit(0);
