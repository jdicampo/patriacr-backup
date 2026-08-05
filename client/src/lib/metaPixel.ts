/**
 * Meta Pixel bridge for a single-page app.
 *
 * The snippet in `index.html` fires one PageView when the document loads. In a SPA
 * that is the only one Meta would ever receive: moving from the front page to a
 * story never reloads the document, so every article read would go uncounted and
 * remarketing audiences would be built from landing hits alone.
 *
 * This module reports the subsequent navigations. The first load is deliberately
 * skipped so the pixel is not credited twice for the same view.
 */

/** Numeric pixel id, kept here so the value lives in exactly one place. */
export const META_PIXEL_ID = "2809194482783823";

type Fbq = (...args: unknown[]) => void;

/** Reads the queue installed by the base snippet, if it loaded at all. */
const getFbq = (): Fbq | null => {
  const candidate = (window as unknown as { fbq?: unknown }).fbq;
  return typeof candidate === "function" ? (candidate as Fbq) : null;
};

/**
 * Reports a PageView for `path`.
 *
 * Returns whether the event was actually sent, which is what makes the behaviour
 * testable and lets callers stay silent when an ad blocker removed the pixel.
 */
export const trackPageView = (path: string): boolean => {
  const fbq = getFbq();
  if (!fbq) return false;
  // `PageView` is a standard event, so it goes through `track`, not `trackCustom`.
  fbq("track", "PageView", { page_path: path });
  return true;
};

/**
 * Decides whether a navigation deserves an event.
 *
 * Two cases are filtered out: the very first render, already reported by the base
 * snippet, and a re-render that lands on the same path (React may re-run effects
 * without the location having changed).
 */
export const shouldTrack = (
  path: string,
  previous: string | null
): boolean => {
  if (previous === null) return false;
  return path !== previous;
};

