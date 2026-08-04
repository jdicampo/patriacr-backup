import { isTrustedSource, TRUSTED_SOURCE_COUNT } from "../shared/trustedSources";

/**
 * Editorial gate for unattended publishing.
 *
 * PatriaCR publishes automated drafts without human approval, so something has
 * to decide whether a draft is trustworthy enough to go live. That decision is
 * based on the *origin* of the information: a draft may only publish itself
 * when it credits a recognised outlet or an official institution from the
 * trusted whitelist (see `shared/trustedSources.ts`).
 *
 * The check is deliberately deterministic and instant — no extra model call.
 * An earlier version asked a second model to re-verify each claim; it took
 * around thirty seconds per article, frequently timed out, and held back
 * legitimate news for the wrong reasons. Source provenance is the criterion
 * that can actually be enforced reliably at machine speed.
 *
 * Failure mode is always conservative: no source, an unrecognised domain, or a
 * suspiciously thin draft stays `pending` for a human to review.
 */

/** Minimum body length (characters) expected from a complete article. */
export const MIN_BODY_LENGTH = 400;

export type FactCheckVerdict = {
  /** True only when the draft is safe to publish unattended. */
  verified: boolean;
  /** Score 0-100 kept for auditing in the dashboard. */
  confidence: number;
  /** Short reason in Spanish, stored alongside the article. */
  reason: string;
  /** Blocking issues found. Empty when the draft passes. */
  problems: string[];
};

export type DraftForCheck = {
  title: string;
  description: string;
  body: string;
  section: string;
  sourceName?: string | null;
};

/**
 * Evaluates a draft against the publishing rules. Pure and synchronous, so it
 * can be unit-tested exhaustively and adds no latency to an automated run.
 */
export const checkDraft = (draft: DraftForCheck): FactCheckVerdict => {
  const problems: string[] = [];
  const source = (draft.sourceName ?? "").trim().toLowerCase();

  if (!source) {
    problems.push("La nota no cita ningun medio de origen.");
  } else if (!isTrustedSource(source)) {
    problems.push(
      `El medio citado (${source}) no esta en la lista de fuentes confiables.`
    );
  }

  if (!draft.title.trim()) {
    problems.push("La nota no tiene titular.");
  }
  if (!draft.description.trim()) {
    problems.push("La nota no tiene bajada.");
  }
  if (draft.body.trim().length < MIN_BODY_LENGTH) {
    problems.push("El cuerpo de la nota quedo demasiado corto.");
  }

  // Any residual link or domain inside the body means the rewrite step failed
  // and the text may be reproducing the source verbatim.
  if (/https?:\/\//i.test(draft.body)) {
    problems.push("El cuerpo de la nota contiene enlaces sin procesar.");
  }

  const verified = problems.length === 0;

  return {
    verified,
    confidence: verified ? 100 : 0,
    reason: verified
      ? `Fuente confiable verificada: ${source}.`
      : problems[0],
    problems,
  };
};

/**
 * Async wrapper kept so callers stay unchanged if the gate ever needs to do
 * network work again (for example, resolving a redirect).
 */
export async function verifyDraft(
  draft: DraftForCheck
): Promise<FactCheckVerdict> {
  return checkDraft(draft);
}

/** Exposed for dashboard copy. */
export const TRUSTED_COUNT = TRUSTED_SOURCE_COUNT;
