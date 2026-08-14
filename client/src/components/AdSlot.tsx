import { useLocation } from "wouter";
import { useCallback, useEffect, useState } from "react";
import { CONFIG_KEYS, type ConfigKey } from "@shared/sections";
import { AdSenseUnit } from "@/components/AdSenseUnit";
import { THIRD_PARTY_READY_EVENT } from "@/components/DeferredThirdPartyScripts";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { useIsMobile } from "@/hooks/useMobile";
import { configFlag, configValue } from "@/lib/site";
import {
  HOUSE_AD_URL,
  HOUSE_ADVERTISER,
  HOUSE_CREATIVES,
  HOUSE_CREATIVE_DIMENSIONS,
  HOUSE_MOBILE_TOP,
  PLACEMENT_RATIO,
  resolveAdFill,
  type AdPlacement,
} from "@/lib/houseAds";
import { cn } from "@/lib/utils";

const SLOT_KEY: Record<AdPlacement, ConfigKey> = {
  top: CONFIG_KEYS.adsenseSlotTop,
  sidebar: CONFIG_KEYS.adsenseSlotSidebar,
  "in-content": CONFIG_KEYS.adsenseSlotInContent,
  "home-mid": CONFIG_KEYS.adsenseSlotHomeMid,
};

/**
 * Height held for a live unit before it fills, per placement and breakpoint.
 *
 * A responsive AdSense unit has no height until Google answers, so without a
 * floor the page would settle and then jolt when the ad lands. The top values
 * match a standard leaderboard: ~90px on desktop, ~100px on a phone, where
 * Google usually serves a taller format.
 */
const LIVE_MIN_HEIGHT: Record<AdPlacement, { desktop: number; mobile: number }> =
  {
    top: { desktop: 90, mobile: 100 },
    sidebar: { desktop: 250, mobile: 250 },
    "in-content": { desktop: 250, mobile: 250 },
    "home-mid": { desktop: 250, mobile: 250 },
  };

/**
 * AdSense unit type per placement, as created in the publisher's account.
 *
 * The in-content wells use Google's fluid "in-article" unit, which sizes itself
 * from the surrounding text; forcing it into the responsive `auto` format would
 * misrender it. The rest are ordinary display banners.
 */
const LIVE_VARIANT: Record<AdPlacement, "display" | "in-article"> = {
  top: "display",
  sidebar: "display",
  "in-content": "in-article",
  "home-mid": "display",
};

/**
 * Labelled advertising well, styled like the ad blocks on crhoy.com.
 *
 * The well resolves to one of three states, in order:
 *  1. A real AdSense unit, once ads are enabled and both the publisher id and
 *     this placement's slot id are saved in Settings.
 *  2. A CloudLearningCenter house creative while AdSense is under review, so
 *     the space reads as a working ad position rather than an unfinished
 *     placeholder.
 *  3. A plain labelled frame, when house ads are switched off.
 *
 * State 1 can degrade into state 2 at runtime: when Google answers a unit with
 * no ad it marks it `unfilled`, and the reserved height would otherwise sit
 * there empty under a "Publicidad" label. The house creative is better use of
 * that space, and it is what the reader saw before AdSense went live anyway.
 *
 * All three states occupy the same geometry, so the switch to live ads never
 * reflows the page. The AdSense loader is declared once in
 * `client/index.html`; this component only registers individual units.
 */
export function AdSlot({
  placement,
  className,
  label = "Publicidad",
}: {
  placement: AdPlacement;
  className?: string;
  label?: string;
}) {
  const { config } = useSiteConfig();
  const enabled = configFlag(config, CONFIG_KEYS.adsenseEnabled);
  const clientId = configValue(config, CONFIG_KEYS.adsenseClientId);
  const slotId = configValue(config, SLOT_KEY[placement]);
  const houseEnabled = configFlag(config, CONFIG_KEYS.houseAdsEnabled);
  const [pathname] = useLocation();

  const fill = resolveAdFill({
    adsenseEnabled: enabled,
    clientId,
    slotId,
    houseAdsEnabled: houseEnabled,
  });
  // Reset on navigation: the next route mounts a new unit, which deserves its
  // own verdict rather than inheriting the previous page's.
  const [unfilled, setUnfilled] = useState(false);
  useEffect(() => setUnfilled(false), [pathname, placement, slotId]);
  const markUnfilled = useCallback(() => setUnfilled(true), []);

  const [thirdPartyReady, setThirdPartyReady] = useState(() =>
    Boolean((window as Window & { __patriacrThirdPartyReady?: boolean }).__patriacrThirdPartyReady)
  );
  useEffect(() => {
    const markReady = () => setThirdPartyReady(true);
    window.addEventListener(THIRD_PARTY_READY_EVENT, markReady);
    return () => window.removeEventListener(THIRD_PARTY_READY_EVENT, markReady);
  }, []);

  const live = thirdPartyReady && fill === "adsense" && !unfilled;
  // An unfilled unit falls back to the house creative, but only if house ads are
  // switched on; otherwise the well collapses to the plain labelled frame.
  const house =
    thirdPartyReady && (fill === "house" || (fill === "adsense" && unfilled && houseEnabled));
  const creative = HOUSE_CREATIVES[placement];
  const isMobile = useIsMobile();
  // The 5:1 leaderboard is unreadable on a phone, so the top well falls back to
  // the medium-rectangle creative there. Live AdSense units stay responsive on
  // their own, so this only affects the house artwork.
  const useMobileTop = placement === "top" && isMobile;
  const houseImage = useMobileTop ? HOUSE_MOBILE_TOP.image : creative.image;
  const dimensions = useMobileTop ? HOUSE_MOBILE_TOP : HOUSE_CREATIVE_DIMENSIONS[placement];
  const ratio = useMobileTop
    ? HOUSE_MOBILE_TOP.ratio
    : PLACEMENT_RATIO[placement];
  const liveHeight = isMobile
    ? LIVE_MIN_HEIGHT[placement].mobile
    : LIVE_MIN_HEIGHT[placement].desktop;

  return (
    <aside
      className={cn(
        "w-full overflow-hidden border-y border-border bg-muted/40",
        className
      )}
      aria-label={label}>
      <p className="kicker flex items-center justify-center gap-1.5 px-2 pt-1.5 text-center text-muted-foreground/70">
        <span>{label}</span>
        {house && (
          <>
            <span aria-hidden="true">·</span>
            <span className="normal-case tracking-normal">
              {HOUSE_ADVERTISER}
            </span>
          </>
        )}
      </p>
      <div className="px-2 pb-2 pt-1">
        {live ? (
          // Keyed by route and placement: client-side navigation must mount a
          // fresh `<ins>`, or the push lands on one Google already filled and
          // throws "All ins elements already have ads in them".
          <AdSenseUnit
            key={`${pathname}:${placement}:${slotId}`}
            clientId={clientId}
            slotId={slotId}
            variant={LIVE_VARIANT[placement]}
            minHeight={liveHeight}
            onUnfilled={markUnfilled}
            className="w-full" />
        ) : house ? (
          <a
            href={HOUSE_AD_URL}
            target="_blank"
            rel="noreferrer noopener sponsored"
            aria-label={creative.alt}
            className="group block w-full overflow-hidden rounded-sm bg-[#0A1B3D] outline-none ring-offset-2 ring-offset-background transition-opacity duration-200 hover:opacity-95 focus-visible:ring-2 focus-visible:ring-primary">
            <img
              src={houseImage}
              alt={creative.alt}
              width={dimensions.width}
              height={dimensions.height}
              loading="lazy"
              decoding="async"
              className="block h-full w-full object-cover"
              style={{ aspectRatio: ratio }} />
          </a>
        ) : (
          <div
            className="flex w-full items-center justify-center"
            style={{ aspectRatio: ratio }}>
            <span className="text-xs text-muted-foreground/60">
              Espacio publicitario
            </span>
          </div>
        )}
      </div>
    </aside>
  );
}
