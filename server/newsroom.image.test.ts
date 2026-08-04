import { afterEach, describe, expect, it, vi } from "vitest";

const generateImage = vi.fn();
vi.mock("./_core/imageGeneration", () => ({
  generateImage: (args: unknown) => generateImage(args),
}));

const { renderCoverImage } = await import("./newsroom");

afterEach(() => {
  generateImage.mockReset();
});

describe("renderCoverImage", () => {
  it("uses the draft prompt when the first attempt succeeds", async () => {
    generateImage.mockResolvedValueOnce({ url: "/manus-storage/a.png" });
    const cover = await renderCoverImage(
      { imagePrompt: "Container port at dusk", title: "Puertos" },
      "negocios"
    );
    expect(cover?.url).toBe("/manus-storage/a.png");
    // A generated image is always labelled as such, never passed off as a photo.
    expect(cover?.provenance).toBe("generated");
    expect(generateImage).toHaveBeenCalledTimes(1);
    const prompt = generateImage.mock.calls[0][0].prompt as string;
    expect(prompt).toContain("Container port at dusk");
    // Guardrails against text/watermarks must always travel with the prompt.
    expect(prompt).toContain("no watermarks");
    // Never invent a recognisable human face for a real news story.
    expect(prompt.toLowerCase()).toContain("no identifiable people");
    expect(prompt.toLowerCase()).toContain("no faces");
  });

  it("retries with a generic section prompt when the first attempt fails", async () => {
    generateImage
      .mockRejectedValueOnce(new Error("content rejected"))
      .mockResolvedValueOnce({ url: "/manus-storage/fallback.png" });

    const cover = await renderCoverImage(
      { imagePrompt: "something the model refused", title: "Nota" },
      "sucesos"
    );

    expect(cover?.url).toBe("/manus-storage/fallback.png");
    expect(generateImage).toHaveBeenCalledTimes(2);
    const retryPrompt = generateImage.mock.calls[1][0].prompt as string;
    expect(retryPrompt).toContain("Sucesos");
    expect(retryPrompt).toContain("Costa Rican");
  });

  it("keeps the international scenery hint for global sections", async () => {
    generateImage.mockResolvedValueOnce({ url: "/manus-storage/b.png" });
    await renderCoverImage(
      { imagePrompt: "Trading floor", title: "Mercados" },
      "internacionales"
    );
    expect(generateImage.mock.calls[0][0].prompt).toContain(
      "International setting"
    );
  });

  it("returns undefined only after both attempts fail", async () => {
    generateImage
      .mockRejectedValueOnce(new Error("boom"))
      .mockRejectedValueOnce(new Error("boom again"));

    const cover = await renderCoverImage(
      { imagePrompt: "x", title: "y" },
      "tecnologia"
    );

    // The UI then renders the section placeholder card, never a broken image.
    expect(cover).toBeUndefined();
    expect(generateImage).toHaveBeenCalledTimes(2);
  });
});
