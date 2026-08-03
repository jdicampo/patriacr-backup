import { describe, expect, it } from "vitest";
import { sanitizeBody } from "./newsroom";
import {
  EXPIRY_DEFAULTS,
  normalizeSourceName,
  parseExpiryDays,
} from "../shared/sections";

describe("sanitizeBody", () => {
  it("removes markdown links but keeps the visible label", () => {
    const output = sanitizeBody(
      "El informe fue publicado por [Investing](https://investing.com/news/abc) esta semana."
    );
    expect(output).not.toContain("investing.com");
    expect(output).not.toContain("](");
    expect(output).toContain("Investing");
  });

  it("strips bare URLs and www references", () => {
    const output = sanitizeBody(
      "Mas detalles en https://www.crhoy.com/nota-123 y en www.teletica.com/otra."
    );
    expect(output).not.toMatch(/https?:\/\//);
    expect(output).not.toContain("crhoy");
    expect(output).not.toContain("teletica");
  });

  it("strips bare domain mentions inside the copy", () => {
    const output = sanitizeBody(
      "Segun investing.com, el barril subio un 2% durante la jornada."
    );
    expect(output).not.toContain("investing.com");
    expect(output).toContain("el barril subio");
  });

  it("drops trailing credit lines added by the model", () => {
    const output = sanitizeBody(
      [
        "Primer parrafo de la nota con informacion verificable.",
        "",
        "Fuente: nacion.com",
        "Lea la nota original",
      ].join("\n")
    );
    expect(output).not.toMatch(/fuente/i);
    expect(output).not.toMatch(/nota original/i);
    expect(output).toContain("Primer parrafo");
  });

  it("leaves clean editorial copy untouched", () => {
    const clean =
      "La Sala Constitucional ordeno retirar del mercado los insecticidas cuestionados.";
    expect(sanitizeBody(clean)).toBe(clean);
  });
});

describe("normalizeSourceName", () => {
  it("reduces full URLs to a bare domain", () => {
    expect(normalizeSourceName("https://www.investing.com/news/oil")).toBe(
      "investing.com"
    );
  });

  it("cleans markdown wrappers and stray punctuation", () => {
    expect(normalizeSourceName("[crhoy.com](https://crhoy.com)")).toBe(
      "crhoy.com"
    );
  });

  it("returns an empty string for values that are not domains", () => {
    expect(normalizeSourceName("redaccion propia")).toBe("");
    expect(normalizeSourceName(undefined)).toBe("");
  });
});

describe("parseExpiryDays", () => {
  it("defaults the homepage window to two days", () => {
    expect(EXPIRY_DEFAULTS.home).toBe(2);
  });

  it("defaults the section window to a week", () => {
    expect(EXPIRY_DEFAULTS.section).toBe(7);
  });

  it("falls back to the default when the stored value is invalid", () => {
    expect(parseExpiryDays("abc", EXPIRY_DEFAULTS.home)).toBe(
      EXPIRY_DEFAULTS.home
    );
    expect(parseExpiryDays("", EXPIRY_DEFAULTS.section)).toBe(
      EXPIRY_DEFAULTS.section
    );
    expect(parseExpiryDays(undefined, 5)).toBe(5);
  });

  it("accepts editor-provided windows and clamps extremes", () => {
    expect(parseExpiryDays("3", EXPIRY_DEFAULTS.home)).toBe(3);
    expect(parseExpiryDays("0", EXPIRY_DEFAULTS.home)).toBe(
      EXPIRY_DEFAULTS.home
    );
    expect(parseExpiryDays("9999", EXPIRY_DEFAULTS.section)).toBeLessThanOrEqual(
      365
    );
  });
});
