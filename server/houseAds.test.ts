import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  HOUSE_AD_URL,
  HOUSE_CREATIVES,
  HOUSE_MOBILE_TOP,
  PLACEMENT_RATIO,
  resolveAdFill,
} from "../client/src/lib/houseAds";
import { CONFIG_DEFAULTS, CONFIG_KEYS } from "../shared/sections";

/**
 * The three reserved ad wells run CloudLearningCenter creatives while Google
 * reviews the site, and must hand the space over to real AdSense units the
 * moment the editor saves a slot id — without a code change. These tests pin
 * that hand-off, the labelling AdSense requires, and the fact that both states
 * reserve identical geometry so approval day causes no layout shift.
 */
const PLACEMENTS = ["top", "sidebar", "in-content"] as const;

const base = {
  adsenseEnabled: true,
  clientId: "ca-pub-3027867043533831",
  slotId: "1234567890",
  houseAdsEnabled: true,
};

describe("ad well hand-off", () => {
  it("serves the house creative while no slot id is configured", () => {
    expect(resolveAdFill({ ...base, slotId: "" })).toBe("house");
  });

  it("serves the house creative while AdSense is switched off", () => {
    expect(resolveAdFill({ ...base, adsenseEnabled: false })).toBe("house");
  });

  it("switches to AdSense as soon as publisher and slot are both saved", () => {
    expect(resolveAdFill(base)).toBe("adsense");
  });

  it("treats whitespace-only ids as unconfigured", () => {
    expect(resolveAdFill({ ...base, slotId: "   " })).toBe("house");
    expect(resolveAdFill({ ...base, clientId: "  " })).toBe("house");
  });

  it("leaves a bare frame when house ads are turned off and AdSense is not ready", () => {
    expect(
      resolveAdFill({ ...base, slotId: "", houseAdsEnabled: false })
    ).toBe("empty");
  });

  it("keeps AdSense priority even with house ads enabled", () => {
    expect(resolveAdFill({ ...base, houseAdsEnabled: true })).toBe("adsense");
  });
});

describe("house creatives", () => {
  it("defines artwork, alt text and a CTA for every placement", () => {
    for (const placement of PLACEMENTS) {
      const creative = HOUSE_CREATIVES[placement];
      expect(creative.image).toMatch(/^\/manus-storage\/.+\.webp$/);
      expect(creative.alt.length).toBeGreaterThan(20);
      expect(creative.cta.trim()).not.toBe("");
    }
  });

  it("points every creative at the advertiser site", () => {
    expect(HOUSE_AD_URL).toBe("https://cloudlearningcenter.lat");
  });

  it("reserves a positive aspect ratio for every placement", () => {
    for (const placement of PLACEMENTS) {
      const [width, height] = PLACEMENT_RATIO[placement].split("/");
      expect(Number(width)).toBeGreaterThan(0);
      expect(Number(height)).toBeGreaterThan(0);
    }
  });

  it("uses a distinct creative per placement", () => {
    const images = PLACEMENTS.map(p => HOUSE_CREATIVES[p].image);
    expect(new Set(images).size).toBe(PLACEMENTS.length);
  });

  it("keeps a taller creative for the top well on phones", () => {
    expect(HOUSE_MOBILE_TOP.image).toMatch(/^\/manus-storage\/.+\.webp$/);
    const mobileRatio = Number(HOUSE_MOBILE_TOP.ratio.split("/")[0]);
    const desktopRatio = Number(PLACEMENT_RATIO.top.split("/")[0]);
    // A lower width:height ratio means more vertical room for the copy.
    expect(mobileRatio).toBeLessThan(desktopRatio);
  });

  it("swaps the top creative only on narrow screens", () => {
    const component = readFileSync(
      join(process.cwd(), "client", "src", "components", "AdSlot.tsx"),
      "utf8"
    );
    expect(component).toContain('<source media="(max-width: 767px)"');
    expect(component).toContain('srcSet={HOUSE_MOBILE_TOP.image}');
    expect(component).not.toContain("useIsMobile");
  });
});

describe("ad well configuration", () => {
  it("ships the house-ads switch on by default", () => {
    expect(CONFIG_KEYS.houseAdsEnabled).toBe("houseAdsEnabled");
    expect(CONFIG_DEFAULTS.houseAdsEnabled).toBe("true");
  });

  it("exposes the switch in the dashboard settings form", () => {
    const settings = readFileSync(
      join(process.cwd(), "client", "src", "pages", "admin", "Settings.tsx"),
      "utf8"
    );
    expect(settings).toContain('key: "houseAdsEnabled"');
  });

  it("keeps the Publicidad label on the well in every state", () => {
    const component = readFileSync(
      join(process.cwd(), "client", "src", "components", "AdSlot.tsx"),
      "utf8"
    );
    expect(component).toContain('label = "Publicidad"');
    // The label sits outside the three-state branch, so it is never dropped.
    const labelIndex = component.indexOf("{label}");
    const branchIndex = component.indexOf("{live ? (");
    expect(labelIndex).toBeGreaterThan(0);
    expect(labelIndex).toBeLessThan(branchIndex);
  });

  it("marks the house creative as sponsored for crawlers", () => {
    const component = readFileSync(
      join(process.cwd(), "client", "src", "components", "AdSlot.tsx"),
      "utf8"
    );
    expect(component).toContain("sponsored");
  });
});
