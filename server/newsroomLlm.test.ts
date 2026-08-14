import { describe, expect, it } from "vitest";
import { isBuiltInGenerationUnavailable } from "./newsroomLlm";

describe("newsroom LLM fallback classifier", () => {
  it("activa el respaldo solo ante el rechazo 412 de disponibilidad confirmado", () => {
    expect(
      isBuiltInGenerationUnavailable(
        new Error(
          'LLM invoke failed: 412 Precondition Failed – {"code":9,"message":"your account has hit a usage exhausted"}'
        )
      )
    ).toBe(true);
  });

  it("no oculta errores ajenos al rechazo de disponibilidad", () => {
    expect(
      isBuiltInGenerationUnavailable(
        new Error("LLM invoke failed: 429 Too Many Requests")
      )
    ).toBe(false);
    expect(
      isBuiltInGenerationUnavailable(
        new Error("LLM invoke failed: 500 Internal Server Error")
      )
    ).toBe(false);
    expect(isBuiltInGenerationUnavailable(new Error("texto invalido"))).toBe(
      false
    );
  });
});
