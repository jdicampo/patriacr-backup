import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(resolve(process.cwd(), path), "utf8");

describe("flujo de variantes WebP", () => {
  it("declara y expone las tres variantes al sitio público", () => {
    const schema = read("drizzle/schema.ts");
    const publicRouter = read("server/routers/public.ts");

    for (const field of ["imageCardUrl", "imageHeroUrl", "imageMobileUrl"]) {
      expect(schema).toContain(`${field}: text("${field}")`);
      expect(publicRouter).toContain(`${field}: row.${field} ?? null`);
    }
  });

  it("genera variantes cuando se guarda una portada y las consume en tarjetas", () => {
    const adminRouter = read("server/routers/admin.ts");
    const cards = read("client/src/components/ArticleCards.tsx");

    expect(adminRouter).toContain("createArticleImageVariantsFromUrl");
    expect(adminRouter).toContain("requiredImageVariantsForPublication");
    expect(cards).toContain("article.imageCardUrl || article.imageUrl");
    expect(cards).toContain("article.imageHeroUrl || article.imageUrl");
  });

  it("limita la reparación manual a las seis notas más recientes", () => {
    const repairScript = read("scripts/backfill-image-variants.mts");

    expect(repairScript).toContain("Math.min(parsedLimit, 6)");
    expect(repairScript).toContain('process.argv[2] ?? "6"');
  });
});
