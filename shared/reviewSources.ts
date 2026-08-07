/**
 * Outlets whose stories always wait for an editor.
 *
 * The editor asked that anything coming from La Nación or CRHoy be approved by
 * hand instead of going live unattended. These are the two largest newsrooms in
 * the country and the ones most likely to be quoted back at us, so the cost of
 * a bad automatic publication is highest there.
 *
 * The gate is on the SOURCE, not on the story's content, so it is deliberately
 * independent of the fact-check verdict: a note from these outlets waits even
 * when the verifier is happy with it.
 */
import { normalizeSourceName } from "./sections";

/** Editable from the panel; this is only the starting value. */
export const DEFAULT_REVIEW_SOURCES = "nacion.com, crhoy.com";

/**
 * Parses the configured list into comparable domains.
 *
 * Accepts what an editor would actually type: full URLs, `www.` prefixes, upper
 * case, and separation by commas, semicolons or newlines.
 */
export const parseReviewSources = (raw: string | null | undefined): string[] => {
  if (!raw) return [];
  const seen = new Set<string>();
  for (const part of raw.split(/[,;\n]+/)) {
    const domain = normalizeSourceName(part);
    if (domain) seen.add(domain);
  }
  return Array.from(seen);
};

/**
 * Whether a story from `source` must wait for approval.
 *
 * Subdomains count: `deportes.crhoy.com` is CRHoy. The check is on domain-label
 * boundaries rather than a substring match, so a lookalike domain that merely
 * ends in the same letters — `micrhoy.com` — does not trigger the gate.
 */
export const requiresApproval = (
  source: string | null | undefined,
  configured: string | null | undefined
): boolean => {
  const domain = normalizeSourceName(source);
  if (!domain) return false;
  return parseReviewSources(configured).some(
    listed => domain === listed || domain.endsWith(`.${listed}`)
  );
};

/** Reason recorded on the note, so the queue explains itself. */
export const approvalReason = (source: string | null | undefined): string =>
  `Retenida para revision: las notas de ${normalizeSourceName(source) || "este medio"} requieren aprobacion manual antes de publicarse.`;
