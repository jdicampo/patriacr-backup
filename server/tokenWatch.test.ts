import { describe, expect, it } from "vitest";
import { describeTokenExpiry } from "../shared/tokenExpiry";
import {
  buildTokenNotice,
  shouldNotifyToken,
  tokenNoticeMarker,
} from "./tokenWatch";

const NOW = Date.UTC(2026, 7, 5, 12, 0, 0);
const DAY = 86_400_000;

const statusIn = (days: number) =>
  describeTokenExpiry({ expiresAt: NOW + days * DAY, now: NOW });

describe("shouldNotifyToken", () => {
  it("stays silent while the token is far from expiring", () => {
    expect(
      shouldNotifyToken({ status: statusIn(30), lastMarker: "" })
    ).toBe(false);
  });

  it("notifies on the first day inside the five-day window", () => {
    expect(shouldNotifyToken({ status: statusIn(5), lastMarker: "" })).toBe(
      true
    );
  });

  it("does not repeat the same day (ten-minute cron must not spam)", () => {
    const status = statusIn(4);
    const marker = tokenNoticeMarker(status);
    expect(shouldNotifyToken({ status, lastMarker: marker })).toBe(false);
  });

  it("notifies again when the day count drops", () => {
    const yesterday = tokenNoticeMarker(statusIn(4));
    expect(
      shouldNotifyToken({ status: statusIn(3), lastMarker: yesterday })
    ).toBe(true);
  });

  it("notifies when the token finally expires even if warned before", () => {
    const warned = tokenNoticeMarker(statusIn(1));
    const expired = describeTokenExpiry({ expiresAt: NOW - DAY, now: NOW });
    expect(shouldNotifyToken({ status: expired, lastMarker: warned })).toBe(
      true
    );
  });

  it("ignores permanent and unknown tokens", () => {
    const permanent = describeTokenExpiry({
      expiresAt: null,
      neverExpires: true,
      now: NOW,
    });
    const unknown = describeTokenExpiry({ expiresAt: null, now: NOW });
    expect(shouldNotifyToken({ status: permanent, lastMarker: "" })).toBe(false);
    expect(shouldNotifyToken({ status: unknown, lastMarker: "" })).toBe(false);
  });
});

describe("buildTokenNotice", () => {
  it("writes a warning notice pointing at the guide", () => {
    const notice = buildTokenNotice(statusIn(3));
    expect(notice.title).toContain("por caducar");
    expect(notice.content).toContain("GUIA-REDES.md");
    expect(notice.content).toContain("3 días");
  });

  it("says publishing is stopped once expired", () => {
    const expired = describeTokenExpiry({ expiresAt: NOW - DAY, now: NOW });
    const notice = buildTokenNotice(expired);
    expect(notice.title).toContain("caducó");
    expect(notice.content).toContain("detenido");
  });
});
