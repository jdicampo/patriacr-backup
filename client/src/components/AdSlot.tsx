import { useEffect, useRef } from "react";
import { CONFIG_KEYS, type ConfigKey } from "@shared/sections";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { useIsMobile } from "@/hooks/useMobile";
import { configFlag, configValue } from "@/lib/site";
import {
  HOUSE_AD_URL,
  HOUSE_ADVERTISER,
  HOUSE_CREATIVES,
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
};

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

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
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);

  const fill = resolveAdFill({
    adsenseEnabled: enabled,
    clientId,
    slotId,
    houseAdsEnabled: houseEnabled,
  });
  const live = fill === "adsense";
  const house = fill === "house";
  const creative = HOUSE_CREATIVES[placement];
  const isMobile = useIsMobile();
  // The 5:1 leaderboard is unreadable on a phone, so the top well falls back to
  // the medium-rectangle creative there. Live AdSense units stay responsive on
  // their own, so this only affects the house artwork.
  const useMobileTop = placement === "top" && isMobile;
  const houseImage = useMobileTop ? HOUSE_MOBILE_TOP.image : creative.image;
  const ratio = useMobileTop
    ? HOUSE_MOBILE_TOP.ratio
    : PLACEMENT_RATIO[placement];

  useEffect(() => {
    if (!live) return;
    if (pushedRef.current || !insRef.current) return;
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      /* AdSense retries on its own once the loader is ready */
    }
  }, [live, clientId, slotId]);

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
          <div
            className="flex w-full items-center justify-center"
            style={{ aspectRatio: ratio }}>
            <ins
              ref={insRef}
              className="adsbygoogle block w-full"
              style={{ display: "block" }}
              data-ad-client={clientId}
              data-ad-slot={slotId}
              data-ad-format="auto"
              data-full-width-responsive="true" />
          </div>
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
              loading="lazy"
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
