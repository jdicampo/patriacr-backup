import { describe, expect, it } from "vitest";
import {
  generateCoverWithOpenAi,
  improveArticleWithOpenAi,
  SOCIAL_LINK_CTA,
} from "./openaiEditorial";

/**
 * It makes one small paid text request only when explicitly enabled. The normal
 * suite skips it, so a routine deploy never spends API usage.
 */
describe.runIf(process.env.OPENAI_LIVE_TEST === "1")("respuesta editorial real de OpenAI", () => {
  it(
    "devuelve la estructura que revisa el editor sin inventar las cifras",
    async () => {
      const result = await improveArticleWithOpenAi({
        title: "Costa Rica anuncia 48 becas para estudiantes",
        description:
          "El Ministerio de Educación informó que las ayudas se entregarán en agosto de 2026.",
        body:
          "El Ministerio de Educación informó que 48 estudiantes recibirán una beca en Costa Rica durante 2026. La entrega comenzará en agosto.",
      });
      expect(result.title).toBeTruthy();
      expect(result.description).toBeTruthy();
      expect(result.body).toContain("48");
      expect(result.socialPost).toContain(SOCIAL_LINK_CTA);
      expect(result.verificationStatus).toBe("fuente_no_disponible");
    },
    120_000
  );
});

describe.runIf(process.env.OPENAI_LIVE_IMAGE_TEST === "1")(
  "portada contextual real de OpenAI",
  () => {
    it(
      "genera y guarda una imagen JPEG sin asociarla a ninguna nota",
      async () => {
        const result = await generateCoverWithOpenAi({
          title: "Costa Rica anuncia 48 becas para estudiantes",
          description:
            "El Ministerio de Educación informó que las ayudas se entregarán en agosto de 2026.",
          body:
            "El Ministerio de Educación informó que 48 estudiantes recibirán una beca en Costa Rica durante 2026. La entrega comenzará en agosto.",
        });
        expect(result.url).toMatch(/^\/manus-storage\//);
      },
      180_000
    );
  }
);
