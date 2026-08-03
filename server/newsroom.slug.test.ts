import { describe, expect, it } from "vitest";
import {
  CONFIG_DEFAULTS,
  CONFIG_KEYS,
  RATING_MAX,
  RATING_MIN,
  SECTIONS,
  SECTION_KEYS,
  isSectionKey,
  sectionLabel,
  slugify,
} from "../shared/sections";

describe("slugify", () => {
  it("folds accents and spaces into a url-safe slug", () => {
    expect(slugify("Educación pública en Costa Rica")).toBe(
      "educacion-publica-en-costa-rica"
    );
  });

  it("strips punctuation and collapses separators", () => {
    expect(slugify("¡Alerta! Sismo de 5.2 -- en Nicoya")).toBe(
      "alerta-sismo-de-5-2-en-nicoya"
    );
  });

  it("never leaves leading or trailing dashes", () => {
    const slug = slugify("--- Gobierno anuncia plan ---");
    expect(slug.startsWith("-")).toBe(false);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("caps very long titles", () => {
    expect(slugify("palabra ".repeat(60)).length).toBeLessThanOrEqual(180);
  });
});

describe("editorial taxonomy", () => {
  it("exposes the eight required sections", () => {
    expect(SECTION_KEYS).toHaveLength(8);
    expect([...SECTION_KEYS]).toEqual([
      "sucesos",
      "nacionales",
      "deportes",
      "internacionales",
      "tecnologia",
      "politica",
      "entretenimiento",
      "negocios",
    ]);
  });

  it("scopes Costa Rica desks and global desks correctly", () => {
    const global = SECTION_KEYS.filter(
      key => SECTIONS[key].scope === "global"
    );
    expect(global.sort()).toEqual(
      ["internacionales", "negocios", "tecnologia"].sort()
    );
  });

  it("resolves labels and validates keys", () => {
    expect(isSectionKey("deportes")).toBe(true);
    expect(isSectionKey("farándula")).toBe(false);
    expect(sectionLabel("politica")).toBe("Política");
  });

  it("keeps the internal rating range at 1..5", () => {
    expect(RATING_MIN).toBe(1);
    expect(RATING_MAX).toBe(5);
  });

  it("ships a default contact email that the dashboard can override", () => {
    expect(CONFIG_DEFAULTS[CONFIG_KEYS.contactEmail]).toContain("@");
    expect(CONFIG_DEFAULTS[CONFIG_KEYS.automationPerSection]).toBe("3");
  });
});
