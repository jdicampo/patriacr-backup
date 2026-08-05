import { describe, expect, it } from "vitest";
import {
  TOKEN_WARNING_DAYS,
  describeTokenExpiry,
  tokenNeedsAttention,
} from "../shared/tokenExpiry";

const NOW = Date.UTC(2026, 7, 5, 12, 0, 0);
const DAY = 86_400_000;

describe("describeTokenExpiry", () => {
  it("reports a permanent token without a countdown", () => {
    const status = describeTokenExpiry({
      expiresAt: null,
      neverExpires: true,
      now: NOW,
    });
    expect(status.level).toBe("permanent");
    expect(status.daysLeft).toBeNull();
    expect(status.message).toContain("no caduca");
  });

  it("reports unknown when Meta gives no expiry", () => {
    const status = describeTokenExpiry({ expiresAt: null, now: NOW });
    expect(status.level).toBe("unknown");
    expect(status.daysLeft).toBeNull();
  });

  it("stays quiet while expiry is beyond the warning window", () => {
    const status = describeTokenExpiry({
      expiresAt: NOW + 30 * DAY,
      now: NOW,
    });
    expect(status.level).toBe("ok");
    expect(status.daysLeft).toBe(30);
    expect(tokenNeedsAttention(status.level)).toBe(false);
  });

  it("warns exactly at the five-day boundary", () => {
    const status = describeTokenExpiry({
      expiresAt: NOW + TOKEN_WARNING_DAYS * DAY,
      now: NOW,
    });
    expect(status.level).toBe("warning");
    expect(status.daysLeft).toBe(TOKEN_WARNING_DAYS);
    expect(tokenNeedsAttention(status.level)).toBe(true);
  });

  it("does not warn one day before the boundary opens", () => {
    const status = describeTokenExpiry({
      expiresAt: NOW + (TOKEN_WARNING_DAYS + 1) * DAY,
      now: NOW,
    });
    expect(status.level).toBe("ok");
  });

  it("uses singular wording with one day left", () => {
    const status = describeTokenExpiry({ expiresAt: NOW + DAY, now: NOW });
    expect(status.level).toBe("warning");
    expect(status.daysLeft).toBe(1);
    expect(status.message).toContain("en 1 día");
  });

  it("says today when less than a day remains", () => {
    const status = describeTokenExpiry({
      expiresAt: NOW + 3 * 3_600_000,
      now: NOW,
    });
    expect(status.level).toBe("warning");
    expect(status.daysLeft).toBe(0);
    expect(status.message).toContain("hoy mismo");
  });

  it("marks a past expiry as expired", () => {
    const status = describeTokenExpiry({ expiresAt: NOW - 2 * DAY, now: NOW });
    expect(status.level).toBe("expired");
    expect(status.daysLeft).toBeLessThan(0);
    expect(tokenNeedsAttention(status.level)).toBe(true);
    expect(status.message).toContain("caducó");
  });

  it("treats the exact expiry instant as expired", () => {
    const status = describeTokenExpiry({ expiresAt: NOW, now: NOW });
    expect(status.level).toBe("expired");
  });

  it("keeps the raw timestamp so the client can format it locally", () => {
    const expiresAt = NOW + 10 * DAY;
    const status = describeTokenExpiry({ expiresAt, now: NOW });
    expect(status.expiresAt).toBe(expiresAt);
  });
});
