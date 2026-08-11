/**
 * Starting rating per source domain.
 *
 * A story from a listed source is CREATED with at most this rating, no matter how
 * relevant the model judged it to be. This is an editorial call by the newsroom
 * owner, not a technical one: some outlets are kept in the feed because they
 * occasionally break something worth knowing, but they should not lead the front
 * page on the model's word alone.
 *
 * It is a floor-setting default, NOT a permanent ceiling: the editor can raise the
 * rating afterwards from the panel and it stays raised. Capping the manual save too
 * made the stars look broken — the value snapped back to 2 with no explanation.
 * Only the writer is bound by this list; a human decision always wins.
 *
 * Side effect worth knowing: the social queue only distributes stories rated at or
 * above `socialMinRating` (4 by default), so a story left at its starting 2 also
 * stays out of Facebook until the editor promotes it.
 */
export const SOURCE_INITIAL_RATINGS: Record<string, number> = {
  "digital506.com": 2,
};

/** @deprecated Kept as an alias so older imports keep compiling. */
export const SOURCE_RATING_CEILINGS = SOURCE_INITIAL_RATINGS;

/** Normalises a stored source name into a bare, comparable domain. */
export const normalizeRatingDomain = (raw: string | null | undefined): string =>
  (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");

/**
 * Starting rating for a source, or `null` when the source has no preset.
 * Subdomains inherit the preset of their parent domain, so `www.digital506.com`
 * and `amp.digital506.com` are both capped.
 */
export const initialRatingForSource = (
  sourceName: string | null | undefined
): number | null => {
  const domain = normalizeRatingDomain(sourceName);
  if (!domain) return null;

  const exact = SOURCE_INITIAL_RATINGS[domain];
  if (exact !== undefined) return exact;

  for (const [listed, preset] of Object.entries(SOURCE_INITIAL_RATINGS)) {
    if (domain.endsWith(`.${listed}`)) return preset;
  }
  return null;
};

/** @deprecated Use `initialRatingForSource`. */
export const ratingCeilingForSource = initialRatingForSource;

/**
 * Applies the source preset to a rating the WRITER proposed. Never call this on a
 * rating a human typed: the editor's judgement is not something to clamp.
 */
export const applyInitialSourceRating = (
  rating: number,
  sourceName: string | null | undefined
): number => {
  const preset = initialRatingForSource(sourceName);
  return preset === null ? rating : Math.min(rating, preset);
};
