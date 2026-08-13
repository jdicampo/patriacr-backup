/**
 * Runs one Technology round for editor review.
 *
 * Nothing is published: autoPublish is false, so every note lands in the review
 * queue. Images are left off here on purpose; the cover is generated afterwards
 * with OpenAI from the finished text, which is what the editor asked for.
 */
import { runNewsroomForSection } from "../server/newsroom";
import { listRecentTitles } from "../server/newsroomDb";

const recent = await listRecentTitles(12);
const titles = Array.isArray(recent)
  ? recent.map((row: { title?: string }) => row.title ?? "").filter(Boolean)
  : [];

const result = await runNewsroomForSection(
  "tecnologia",
  "manual",
  2,
  titles,
  false, // withImages: the cover comes from OpenAI, in a separate step
  false // autoPublish: everything waits for the editor
);

console.log(JSON.stringify(result, null, 2));
process.exit(0);
