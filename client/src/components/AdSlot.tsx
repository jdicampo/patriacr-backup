import { useEffect, useRef } from "react";
import { CONFIG_KEYS, type ConfigKey } from "@shared/sections";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { configFlag, configValue } from "@/lib/site";
import { cn } from "@/lib/utils";

type AdPlacement = "top" | "sidebar" | "in-content";

const SLOT_KEY: Record<AdPlacement, ConfigKey> = {
  top: CONFIG_KEYS.adsenseSlotTop,
  sidebar: CONFIG_KEYS.adsenseSlotSidebar,
  "in-content": CONFIG_KEYS.adsenseSlotInContent,
};

const FRAME: Record<AdPlacement, string> = {
  top: "min-h-[90px] md:min-h-[100px]",
  sidebar: "min-h-[250px]",
  "in-content": "min-h-[110px] md:min-h-[130px]",
};

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

let scriptRequested = false;

/**
 * Injects the AdSense loader once per session. The loader already ships in
 * `client/index.html`, so this only kicks in when the publisher configured in
 * the admin panel differs from the one hardcoded in the document.
 */
function ensureAdSenseScript(clientId: string) {
  if (scriptRequested || typeof document === "undefined") return;
  scriptRequested = true;
  const existing = document.querySelector<HTMLScriptElement>(
    'script[src*="adsbygoogle.js"]'
  );
  if (existing && existing.src.includes(clientId)) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    clientId
  )}`;
  document.head.appendChild(script);
}

/**
 * Reserved Google AdSense space, styled like the labelled ad wells on
 * crhoy.com. When AdSense is not configured yet the block renders as a clearly
 * marked placeholder so the layout keeps its rhythm.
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
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);

  const live = enabled && Boolean(clientId) && Boolean(slotId);

  useEffect(() => {
    if (!live) return;
    ensureAdSenseScript(clientId);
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
      <p className="kicker px-2 pt-1.5 text-center text-muted-foreground/70">
        {label}
      </p>
      <div
        className={cn(
          "flex items-center justify-center px-2 pb-2 pt-1",
          FRAME[placement]
        )}>
        {live ? (
          <ins
            ref={insRef}
            className="adsbygoogle block w-full"
            style={{ display: "block" }}
            data-ad-client={clientId}
            data-ad-slot={slotId}
            data-ad-format="auto"
            data-full-width-responsive="true" />
        ) : (
          <span className="text-xs text-muted-foreground/60">
            Espacio disponible para Google AdSense
          </span>
        )}
      </div>
    </aside>
  );
}
