import { describe, expect, it } from "vitest";
import { sectionExpiryDays } from "../shared/sections";

describe("vigencia editorial por sección", () => {
  it("mantiene Tecnología y Negocios durante 14 días", () => {
    expect(sectionExpiryDays("tecnologia", 7)).toBe(14);
    expect(sectionExpiryDays("negocios", 7)).toBe(14);
  });

  it("conserva el valor global en los demás escritorios", () => {
    expect(sectionExpiryDays("nacionales", 7)).toBe(7);
    expect(sectionExpiryDays("deportes", 10)).toBe(10);
  });
});
