import { describe, expect, it } from "vitest";
import { copyableSocialPostText } from "../shared/socialCopy";

describe("copyableSocialPostText", () => {
  it("conserva el contenido del post y elimina solo espacios externos", () => {
    expect(copyableSocialPostText("  Resumen\n\n#PatriaCR  ")).toBe(
      "Resumen\n\n#PatriaCR"
    );
  });

  it("evita habilitar copiado para un post vacío", () => {
    expect(copyableSocialPostText("   ")).toBe("");
    expect(copyableSocialPostText(null)).toBe("");
  });
});
