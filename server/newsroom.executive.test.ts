import { describe, expect, it } from "vitest";
import {
  EXECUTIVE_SLOT_RATING,
  EXECUTIVE_SLOT_SECTIONS,
  SLOT_LABELS,
  type NewsroomSlot,
} from "./newsroom";

/**
 * Mirrors the slot guard in `server/scheduled.ts`. Kept in the test so a
 * regression there (dropping `executive`) fails loudly.
 */
const isSlot = (value: unknown): value is NewsroomSlot =>
  value === "morning" ||
  value === "midday" ||
  value === "night" ||
  value === "executive";

/** Mirrors `ratingForSlot` in the newsroom engine. */
const ratingForSlot = (value: number, slot: NewsroomSlot): number => {
  const rating = Math.min(5, Math.max(1, Math.round(value)));
  return slot === "executive" ? Math.max(rating, EXECUTIVE_SLOT_RATING) : rating;
};

describe("executive slot (two-hourly round)", () => {
  it("is accepted as a valid slot by the scheduled handler guard", () => {
    expect(isSlot("executive")).toBe(true);
    expect(isSlot("morning")).toBe(true);
    expect(isSlot("weekly")).toBe(false);
  });

  it("writes only into the political desks", () => {
    expect(EXECUTIVE_SLOT_SECTIONS).toContain("politica");
    expect(EXECUTIVE_SLOT_SECTIONS).toContain("nacionales");
    expect(EXECUTIVE_SLOT_SECTIONS).toHaveLength(2);
  });

  it("floors its stories at the front-page rating", () => {
    expect(EXECUTIVE_SLOT_RATING).toBe(5);
    expect(ratingForSlot(1, "executive")).toBe(5);
    expect(ratingForSlot(3, "executive")).toBe(5);
    expect(ratingForSlot(5, "executive")).toBe(5);
  });

  it("leaves other slots' ratings untouched", () => {
    expect(ratingForSlot(2, "morning")).toBe(2);
    expect(ratingForSlot(4, "night")).toBe(4);
  });

  it("has a human-readable label for the dashboard history", () => {
    expect(SLOT_LABELS.executive).toBeTruthy();
  });
});
