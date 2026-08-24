import { describe, expect, it } from "vitest";
import { shouldRenderArticleCover } from "../client/src/lib/articleMedia";

describe("imagen dentro de una nota", () => {
  it("muestra la portada cuando no existe un video", () => {
    expect(shouldRenderArticleCover("/cover.webp", null)).toBe(true);
  });

  it("oculta la portada cuando la nota contiene video", () => {
    expect(shouldRenderArticleCover("/cover.webp", "/video.mp4")).toBe(false);
  });
});
