import { describe, expect, it } from "vitest";
import { ARTICLE_STATUSES, ARTICLE_STATUS_LABELS } from "../shared/sections";

describe("estado editorial semiaprobada", () => {
  it("forma parte del flujo editorial y tiene una etiqueta legible", () => {
    expect(ARTICLE_STATUSES).toContain("semiaprobada");
    expect(ARTICLE_STATUS_LABELS.semiaprobada).toBe("Semiaprobada");
  });

  it("permanece separado de los estados públicos", () => {
    expect(ARTICLE_STATUSES).toEqual([
      "pending",
      "semiaprobada",
      "published",
      "rejected",
    ]);
  });
});
