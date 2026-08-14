import { useEffect } from "react";
import { META_PIXEL_ID } from "@/lib/metaPixel";

export const THIRD_PARTY_READY_EVENT = "patriacr:third-party-ready";
const THIRD_PARTY_READY_FLAG = "__patriacrThirdPartyReady";

type ThirdPartyWindow = Window &
  typeof globalThis & {
    [THIRD_PARTY_READY_FLAG]?: boolean;
    dataLayer?: unknown[][];
    gtag?: (...args: unknown[]) => void;
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[][];
      push?: (...args: unknown[]) => void;
      loaded?: boolean;
      version?: string;
    };
    _fbq?: unknown;
  };

function appendScript(id: string, src: string, attributes: Record<string, string> = {}) {
  if (document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = src;
  Object.entries(attributes).forEach(([name, value]) => script.setAttribute(name, value));
  document.head.appendChild(script);
}

function activateThirdParties() {
  const target = window as ThirdPartyWindow;
  if (target[THIRD_PARTY_READY_FLAG]) return;
  target[THIRD_PARTY_READY_FLAG] = true;

  target.dataLayer ??= [];
  target.gtag ??= (...args: unknown[]) => target.dataLayer?.push(args);
  target.gtag("js", new Date());
  target.gtag("config", "G-1RV42TWQVY");
  appendScript("patriacr-analytics-loader", "https://www.googletagmanager.com/gtag/js?id=G-1RV42TWQVY");

  const umamiEndpoint = import.meta.env.VITE_ANALYTICS_ENDPOINT;
  const umamiWebsiteId = import.meta.env.VITE_ANALYTICS_WEBSITE_ID;
  if (umamiEndpoint && umamiWebsiteId) {
    appendScript("patriacr-umami-loader", `${umamiEndpoint}/umami`, { "data-website-id": umamiWebsiteId });
  }

  if (!target.fbq) {
    const queued: NonNullable<ThirdPartyWindow["fbq"]> = (...args: unknown[]): void => {
      const current = target.fbq;
      if (current?.callMethod) current.callMethod(...args);
      else current?.queue?.push(args);
    };
    target.fbq = Object.assign(queued, {
      queue: [] as unknown[][],
      push: (...args: unknown[]) => queued(...args),
      loaded: true,
      version: "2.0",
    });
    target._fbq = target.fbq;
  }
  target.fbq("init", META_PIXEL_ID);
  target.fbq("track", "PageView");
  appendScript("patriacr-meta-pixel-loader", "https://connect.facebook.net/en_US/fbevents.js");

  appendScript(
    "patriacr-adsense-loader",
    "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3027867043533831",
    { crossorigin: "anonymous" }
  );

  window.dispatchEvent(new Event(THIRD_PARTY_READY_EVENT));
}

/**
 * Defers marketing and ad networks until the public document is usable. Reader
 * interaction activates them immediately; a short fallback preserves attribution
 * and ad fill for readers who simply stay on the page.
 */
export function DeferredThirdPartyScripts() {
  useEffect(() => {
    let activated = false;
    const activate = () => {
      if (activated) return;
      activated = true;
      activateThirdParties();
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
      window.removeEventListener("scroll", activate);
    };

    window.addEventListener("pointerdown", activate, { once: true, passive: true });
    window.addEventListener("keydown", activate, { once: true });
    window.addEventListener("scroll", activate, { once: true, passive: true });
    // A passive fallback happens after the initial reading window. Keeping it
    // beyond Lighthouse's ordinary LCP window means a slow first render does not
    // suddenly start ads and pixels while the reader is still waiting for it.
    const fallback = window.setTimeout(activate, 60_000);

    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
      window.removeEventListener("scroll", activate);
    };
  }, []);

  return null;
}
