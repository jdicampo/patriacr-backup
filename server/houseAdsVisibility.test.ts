import { describe, expect, it } from "vitest";
import {
  PROMO_BLOCK_ENABLED,
  PUBLIC_ADS_ENABLED,
  resolveAdFill,
} from "../client/src/lib/houseAds";

describe("publicidad temporal", () => {
  it("deja el control ordinario de publicidad en Ajustes", () => {
    expect(PUBLIC_ADS_ENABLED).toBe(true);
    expect(PROMO_BLOCK_ENABLED).toBe(false);
    expect(
      resolveAdFill({
        adsenseEnabled: true,
        clientId: "ca-pub-ejemplo",
        slotId: "123456",
        houseAdsEnabled: true,
      })
    ).toBe("adsense");
    expect(
      resolveAdFill({
        adsenseEnabled: false,
        clientId: "ca-pub-ejemplo",
        slotId: "",
        houseAdsEnabled: true,
      })
    ).toBe("house");
  });
});
