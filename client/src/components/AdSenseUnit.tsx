import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * A single AdSense `<ins>` unit, adapted to a client-routed app.
 *
 * Google's copy-paste snippet assumes a full page load: the inline
 * `adsbygoogle.push({})` runs once, while the browser is still parsing, and the
 * slot is guaranteed to be laid out and empty. Neither assumption holds here, so
 * this component enforces both explicitly.
 *
 * Two failure modes drive the design:
 *
 *  - "All ins elements already have ads in them" — a push that lands on an `<ins>`
 *    Google has already filled. Callers give this component a `key` tied to the
 *    route so navigation mounts a genuinely new element, and the push is guarded
 *    per mount rather than per render.
 *  - "availableWidth=0" — a push issued while the slot has no measurable width,
 *    which Google treats as an unfillable request. The push therefore waits for a
 *    non-zero width, observed rather than assumed, since the well can mount inside
 *    a container that is still collapsing into place.
 *
 * The loader script itself lives once in `client/index.html`; this renders only
 * the unit.
 */
export function AdSenseUnit({
  clientId,
  slotId,
  /**
   * `display` is the responsive banner (auto format). `in-article` is Google's
   * fluid unit for the middle of a story: it takes its own width and typography
   * cues from the surrounding text, so it must not be forced into `auto`.
   */
  variant = "display",
  /** Reserved height in px, so the arriving ad does not shove content down. */
  minHeight,
  className,
}: {
  clientId: string;
  slotId: string;
  variant?: "display" | "in-article";
  minHeight: number;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const pushedRef = useRef(false);
  const [ready, setReady] = useState(false);

  // Wait until the slot actually occupies horizontal space.
  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    if (node.offsetWidth > 0) {
      setReady(true);
      return;
    }
    // Older browsers without ResizeObserver simply push on the next frame; a
    // missed measurement is better than never rendering the unit at all.
    if (typeof ResizeObserver === "undefined") {
      const timer = window.setTimeout(() => setReady(true), 250);
      return () => window.clearTimeout(timer);
    }
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setReady(true);
          observer.disconnect();
          return;
        }
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || pushedRef.current) return;
    // Set before the call: if Google throws, retrying against the same filled
    // `<ins>` would only repeat the error.
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      /* The loader replays the queue once it finishes booting. */
    }
  }, [ready]);

  const inArticle = variant === "in-article";

  return (
    <div ref={wrapRef} className={className} style={{ minHeight }}>
      {inArticle ? (
        <ins
          className="adsbygoogle"
          style={{
            display: "block",
            textAlign: "center",
            width: "100%",
            minHeight,
          }}
          data-ad-layout="in-article"
          data-ad-format="fluid"
          data-ad-client={clientId}
          data-ad-slot={slotId} />
      ) : (
        <ins
          className="adsbygoogle"
          style={{ display: "block", width: "100%", minHeight }}
          data-ad-client={clientId}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true" />
      )}
    </div>
  );
}
