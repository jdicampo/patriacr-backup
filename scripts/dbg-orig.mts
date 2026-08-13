import { getArticleById } from "../server/newsroomDb";
const a = (await getArticleById(11970001))!;
const text = `${a.title}\n${a.description}\n${a.body}`;
for (const w of ["Twitter", "LinkedIn", "X", "redes"]) {
  const i = text.indexOf(w);
  console.log(w.padEnd(10), i >= 0 ? "SÍ -> ..." + text.slice(Math.max(0, i - 90), i + 60).replace(/\n/g, " ") : "no");
}
process.exit(0);
