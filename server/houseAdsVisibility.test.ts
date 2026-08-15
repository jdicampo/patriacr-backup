import { describe, expect, it } from "vitest";
import {
  PROMO_BLOCK_ENABLED,
  PUBLIC_ADS_ENABLED,
  resolveAdFill,
} from "../client/src/lib/houseAds";

describe("publicidad temporal", () => {
  it("mantiene el interruptor global apagado sin alterar la lógica de reactivación", () => {
    expect(PUBLIC_ADS_ENABLED).toBe(false);
    expect(PROMO_BLOCK_ENABLED).toBe(false);
    expect(
      resolveAdFill({
        adsenseEnabled: true,
        clientId: "ca-pub-ejemplo",
        slotId: "123456",
        houseAdsEnabled: true,
      })
    ).toBe("adsense");
  });
});
