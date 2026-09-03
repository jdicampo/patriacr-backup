import { describe, expect, it } from "vitest";
import { createArticleImageVariantBuffers } from "./imageVariants";

const ONE_PIXEL_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL0JwAAAABJRU5ErkJggg==";

describe("variantes WebP de portada", () => {
  it("crea tarjeta, portada y versión móvil en WebP", async () => {
    const variants = await createArticleImageVariantBuffers(
      Buffer.from(ONE_PIXEL_PNG, "base64")
    );

    for (const image of Object.values(variants)) {
      expect(image.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(image.subarray(8, 12).toString("ascii")).toBe("WEBP");
    }
  });
});
