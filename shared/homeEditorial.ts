/**
 * Builds the companion list from the chronology feed rather than the rating
 * feed. It deliberately removes the lead item so the sidebar does not repeat
 * the main story while still updating whenever a newer note is published.
 */
export const selectAlsoToday = <T extends { id: number }>(
  latest: readonly T[],
  leadId: number | null | undefined,
  limit = 4
): T[] => latest
  .filter(article => article.id !== leadId)
  .slice(0, limit);

/**
 * Keeps the current-window selection first and fills its remaining slots with
 * the newest published stories outside that window. The archive remains
 * unchanged; this only prevents editorial shelves on the homepage from being
 * left empty on slower news days.
 */
export const fillWithRecentArticles = <T extends { id: number }>(
  preferred: readonly T[],
  recentFallback: readonly T[],
  limit: number
): T[] => {
  const seen = new Set<number>();
  const combined: T[] = [];
  for (const article of [...preferred, ...recentFallback]) {
    if (seen.has(article.id)) continue;
    seen.add(article.id);
    combined.push(article);
    if (combined.length === limit) break;
  }
  return combined;
};
