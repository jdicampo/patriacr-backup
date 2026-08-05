/**
 * Editorial ceilings per source domain.
 *
 * A source listed here can never be stored above the given rating, no matter how
 * relevant the model judged the story to be. This is an editorial call by the
 * newsroom owner, not a technical one: some outlets are kept in the feed because
 * they occasionally break something worth knowing, but they should not lead the
 * front page nor be pushed to social media.
 *
 * Because the social queue only distributes stories rated at or above
 * `socialMinRating` (4 by default), a ceiling of 2 also keeps the outlet out of
 * Facebook and Instagram without having to maintain a second list.
 */
export const SOURCE_RATING_CEILINGS: Record<string, number> = {
  "digital506.com": 2,
};

/** Normalises a stored source name into a bare, comparable domain. */
export const normalizeRatingDomain = (raw: string | null | undefined): string =>
  (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");

/**
 * Ceiling that applies to a source, or `null` when the source is unrestricted.
 * Subdomains inherit the ceiling of their parent domain, so `www.digital506.com`
 * and `amp.digital506.com` are both capped.
 */
export const ratingCeilingForSource = (
  sourceName: string | null | undefined
): number | null => {
  const domain = normalizeRatingDomain(sourceName);
  if (!domain) return null;

  const exact = SOURCE_RATING_CEILINGS[domain];
  if (exact !== undefined) return exact;

  for (const [listed, ceiling] of Object.entries(SOURCE_RATING_CEILINGS)) {
    if (domain.endsWith(`.${listed}`)) return ceiling;
  }
  return null;
};

/** Applies the source ceiling to a rating the model proposed. */
export const applySourceCeiling = (
  rating: number,
  sourceName: string | null | undefined
): number => {
  const ceiling = ratingCeilingForSource(sourceName);
  return ceiling === null ? rating : Math.min(rating, ceiling);
};
