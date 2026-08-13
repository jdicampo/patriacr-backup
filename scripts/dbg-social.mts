/** Diagnostic only: prints the raw social post OpenAI returns. */
import { getArticleById } from "../server/newsroomDb";
import { OPENAI_TEXT_MODEL, editorialSystemPrompt } from "../server/openaiEditorial";
const a = (await getArticleById(11970001))!;
const res = await fetch("https://api.openai.com/v1/responses", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    model: OPENAI_TEXT_MODEL,
    store: false,
    input: [
      { role: "developer", content: editorialSystemPrompt() },
      { role: "user", content: `Devuelve SOLO el post de redes para esta nota.\n\nTITULO: ${a.title}\n\nBAJADA: ${a.description}\n\nCUERPO:\n${a.body.slice(0, 4000)}` },
    ],
    max_output_tokens: 2000,
  }),
});
const p = await res.json() as any;
const text = (p.output ?? []).flatMap((o: any) => o.content ?? []).filter((c: any) => c.type === "output_text").map((c: any) => c.text).join("\n");
console.log("=== post crudo ===");
console.log(text || "(vacío)");
process.exit(0);
