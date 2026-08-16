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
