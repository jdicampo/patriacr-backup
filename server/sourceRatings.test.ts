import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyInitialSourceRating,
  initialRatingForSource,
  normalizeRatingDomain,
  SOURCE_INITIAL_RATINGS,
} from "../shared/sourceRatings";
import { CONFIG_DEFAULTS } from "../shared/sections";

/** Minimum rating a story needs before the queue will post it to social media. */
const SOCIAL_MIN_RATING = Number(CONFIG_DEFAULTS.socialMinRating);
const adminRouter = readFileSync("server/routers/admin.ts", "utf8");
const newsroom = readFileSync("server/newsroom.ts", "utf8");

describe("normalizeRatingDomain", () => {
  it("strips protocol, www and path", () => {
    expect(normalizeRatingDomain("https://www.digital506.com/nota/1")).toBe(
      "digital506.com"
    );
  });

  it("returns an empty string for missing values", () => {
    expect(normalizeRatingDomain(null)).toBe("");
    expect(normalizeRatingDomain(undefined)).toBe("");
    expect(normalizeRatingDomain("   ")).toBe("");
  });
});

describe("initialRatingForSource", () => {
  it("starts digital506.com at 2 as the newsroom owner requested", () => {
    expect(initialRatingForSource("digital506.com")).toBe(2);
  });

  it("also covers subdomains and dirty spellings", () => {
    expect(initialRatingForSource("WWW.Digital506.com")).toBe(2);
    expect(initialRatingForSource("amp.digital506.com")).toBe(2);
    expect(initialRatingForSource("https://digital506.com/politica")).toBe(2);
  });

  it("leaves unlisted outlets with no preset", () => {
    expect(initialRatingForSource("crhoy.com")).toBeNull();
    expect(initialRatingForSource("presidencia.go.cr")).toBeNull();
    expect(initialRatingForSource(null)).toBeNull();
  });

  it("does not touch an outlet that merely contains the listed name", () => {
    expect(initialRatingForSource("nodigital506.com")).toBeNull();
  });
});

describe("applyInitialSourceRating", () => {
  it("lowers what the writer proposed, to seed the note at 2", () => {
    expect(applyInitialSourceRating(5, "digital506.com")).toBe(2);
    expect(applyInitialSourceRating(4, "digital506.com")).toBe(2);
  });

  it("never raises a rating that is already below the preset", () => {
    expect(applyInitialSourceRating(1, "digital506.com")).toBe(1);
  });

  it("leaves unlisted outlets untouched", () => {
    expect(applyInitialSourceRating(5, "crhoy.com")).toBe(5);
  });
});

/**
 * The regression: this preset used to be re-applied on every save, so raising the
 * stars on a digital506 story silently snapped back to 2. The owner asked for a
 * starting rating, not a permanent ceiling.
 */
describe("el editor puede subir la calificacion despues", () => {
  it("solo el redactor automatico aplica el valor inicial", () => {
    expect(newsroom).toContain("applyInitialSourceRating(floored, sourceName)");
  });

  it("ningun camino del panel recorta la calificacion que el editor escribe", () => {
    // createArticle, updateArticle, setStatus y setRating.
    expect(adminRouter).not.toMatch(/applySourceCeiling|applyInitialSourceRating/);
  });

  it("la calificacion se guarda tal cual en los cuatro caminos", () => {
    // createArticle y setRating asignan directo; updateArticle y setStatus lo
    // hacen sobre el objeto de valores. Cuatro caminos, cuatro asignaciones.
    const direct = adminRouter.match(/rating: input\.rating,/g) ?? [];
    const viaValues = adminRouter.match(/values\.rating = input\.rating;/g) ?? [];
    expect(direct.length).toBe(2);
    expect(viaValues.length).toBe(2);
  });

  it("editar el medio de una nota ya no recalcula su calificacion", () => {
    expect(adminRouter).not.toContain("effectiveSource");
  });
});

describe("interaction with social distribution", () => {
  it("keeps every preset outlet below the social minimum until promoted", () => {
    // A story left at its starting rating stays out of Facebook; raising it is
    // exactly how the editor opts one in.
    for (const [domain, preset] of Object.entries(SOURCE_INITIAL_RATINGS)) {
      expect(
        preset,
        `${domain} must start under the social minimum so it is not posted unread`
      ).toBeLessThan(SOCIAL_MIN_RATING);
    }
  });
});
