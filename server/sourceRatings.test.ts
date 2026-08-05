import { describe, expect, it } from "vitest";
import {
  applySourceCeiling,
  normalizeRatingDomain,
  ratingCeilingForSource,
  SOURCE_RATING_CEILINGS,
} from "../shared/sourceRatings";
import { CONFIG_DEFAULTS } from "../shared/sections";

/** Minimum rating a story needs before the queue will post it to social media. */
const SOCIAL_MIN_RATING = Number(CONFIG_DEFAULTS.socialMinRating);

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

describe("ratingCeilingForSource", () => {
  it("caps digital506.com at 2 as the newsroom owner requested", () => {
    expect(ratingCeilingForSource("digital506.com")).toBe(2);
  });

  it("also caps subdomains and dirty spellings of a capped outlet", () => {
    expect(ratingCeilingForSource("WWW.Digital506.com")).toBe(2);
    expect(ratingCeilingForSource("amp.digital506.com")).toBe(2);
    expect(ratingCeilingForSource("https://digital506.com/politica")).toBe(2);
  });

  it("leaves unlisted outlets unrestricted", () => {
    expect(ratingCeilingForSource("crhoy.com")).toBeNull();
    expect(ratingCeilingForSource("presidencia.go.cr")).toBeNull();
    expect(ratingCeilingForSource(null)).toBeNull();
  });

  it("does not cap an outlet that merely contains the capped name", () => {
    expect(ratingCeilingForSource("nodigital506.com")).toBeNull();
  });
});

describe("applySourceCeiling", () => {
  it("lowers a rating above the ceiling", () => {
    expect(applySourceCeiling(5, "digital506.com")).toBe(2);
    expect(applySourceCeiling(4, "digital506.com")).toBe(2);
  });

  it("never raises a rating that is already below the ceiling", () => {
    expect(applySourceCeiling(1, "digital506.com")).toBe(1);
  });

  it("leaves unlisted outlets untouched", () => {
    expect(applySourceCeiling(5, "crhoy.com")).toBe(5);
  });
});

describe("interaction with social distribution", () => {
  it("keeps every capped outlet below the social minimum rating", () => {
    for (const [domain, ceiling] of Object.entries(SOURCE_RATING_CEILINGS)) {
      expect(
        ceiling,
        `${domain} must stay under the social minimum so it is never posted`
      ).toBeLessThan(SOCIAL_MIN_RATING);
    }
  });
});
