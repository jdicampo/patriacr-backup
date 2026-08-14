import { describe, expect, it } from "vitest";
import { newsroomResultHttpStatus } from "./scheduled";

describe("newsroom scheduled outcome", () => {
  it("reporta éxito HTTP únicamente si ninguna sección termina con error", () => {
    expect(newsroomResultHttpStatus([{ error: undefined }])).toBe(200);
    expect(newsroomResultHttpStatus([{ error: "proveedor no disponible" }])).toBe(
      424
    );
    expect(
      newsroomResultHttpStatus([
        { error: undefined },
        { error: "fallo en una sección" },
      ])
    ).toBe(424);
  });
});
