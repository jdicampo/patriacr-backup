import { describe, expect, it } from "vitest";
import { shouldRunAutomaticReadability } from "./newsroom";

describe("newsroom automatic readability gate", () => {
  it("solo invoca la revisión adicional cuando una nota puede publicarse sin editor", () => {
    expect(shouldRunAutomaticReadability(true, true)).toBe(true);
    expect(shouldRunAutomaticReadability(false, true)).toBe(false);
    expect(shouldRunAutomaticReadability(true, false)).toBe(false);
    expect(shouldRunAutomaticReadability(false, false)).toBe(false);
  });
});
