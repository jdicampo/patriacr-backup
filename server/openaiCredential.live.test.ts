import { describe, expect, it } from "vitest";

/**
 * Live credential check. The endpoint only lists model metadata: it neither
 * generates text nor images, and the secret is never interpolated into output.
 */
describe("credencial de OpenAI", () => {
  it("puede consultar el catálogo de modelos", async () => {
    const apiKey = process.env.OPENAI_API_KEY;
    expect(apiKey, "OPENAI_API_KEY debe estar configurada").toBeTruthy();

    const response = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    expect(
      response.ok,
      `OpenAI respondió ${response.status}; revise que la clave sea de la API y esté activa`
    ).toBe(true);

    const payload = (await response.json()) as { data?: unknown[] };
    expect(Array.isArray(payload.data)).toBe(true);
  }, 30_000);
});
