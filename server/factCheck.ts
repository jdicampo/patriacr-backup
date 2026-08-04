import { isTrustedSource, TRUSTED_SOURCE_COUNT } from "../shared/trustedSources";
import { FRESHNESS_DEFAULT_HOURS } from "../shared/sections";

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
 *
 * Since the newsroom rewrites real ingested headlines, the gate also enforces
 * recency: a draft whose underlying report is older than the freshness window
 * is held back, because publishing it would make the site look out of date even
 * when every other rule passes.
 *
 * Hard requirement added after the owner caught a fabricated article: a draft
 * MUST carry the URL of the report it rewrites. Before the ingestion pipeline
 * existed, the model was asked to write "from memory" and to sign the piece with
 * a plausible outlet name, which produced articles crediting Teletica, AP News
 * or CR Hoy for stories those outlets never published. A credit line without a
 * resolvable link is unverifiable by definition, so it is now rejected outright
 * rather than held for review.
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
  /**
   * Canonical URL of the original report. Required for machine-written drafts:
   * without it there is no way to confirm the story exists.
   */
  sourceUrl?: string | null;
  /**
   * Publication instant (epoch ms) of the original report this draft rewrites.
   * Omitted for editor-authored articles, which are not subject to the window.
   */
  sourcePublishedAt?: number | null;
  /** Freshness window in hours. Defaults to the shared editorial setting. */
  freshnessHours?: number;
  /**
   * Set for drafts typed by a human in the dashboard. Those are the editor's own
   * responsibility, so the origin-link requirement does not apply to them.
   */
  authoredByEditor?: boolean;
};

/** True when the value looks like an absolute http(s) URL. */
const isResolvableUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname.includes(".")
    );
  } catch {
    return false;
  }
};

/**
 * Evaluates a draft against the publishing rules. Pure and synchronous, so it
 * can be unit-tested exhaustively and adds no latency to an automated run.
 */
export const checkDraft = (draft: DraftForCheck): FactCheckVerdict => {
  const problems: string[] = [];
  const source = (draft.sourceName ?? "").trim().toLowerCase();
  const originUrl = (draft.sourceUrl ?? "").trim();

  if (!source) {
    problems.push("La nota no cita ningun medio de origen.");
  } else if (!isTrustedSource(source)) {
    problems.push(
      `El medio citado (${source}) no esta en la lista de fuentes confiables.`
    );
  }

  // The origin link is what separates a real story from one the model invented.
  if (!draft.authoredByEditor) {
    if (!originUrl) {
      problems.push(
        "La nota no tiene enlace al articulo original, asi que no se puede verificar que la noticia exista."
      );
    } else if (!isResolvableUrl(originUrl)) {
      problems.push(
        `El enlace de origen (${originUrl}) no es una direccion valida.`
      );
    } else if (source && !isTrustedSource(new URL(originUrl).hostname)) {
      problems.push(
        `El dominio del enlace de origen (${new URL(originUrl).hostname}) no esta en la lista de fuentes confiables.`
      );
    }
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

  // Recency gate. Only applies when an origin timestamp is known.
  const originStamp = draft.sourcePublishedAt;
  if (originStamp !== null && originStamp !== undefined) {
    const windowHours = draft.freshnessHours ?? FRESHNESS_DEFAULT_HOURS;
    const ageHours = (Date.now() - originStamp) / 3_600_000;
    if (!Number.isFinite(ageHours)) {
      problems.push("La fecha de la informacion de origen no es valida.");
    } else if (ageHours > windowHours) {
      problems.push(
        `La informacion de origen tiene ${Math.round(ageHours)} horas y excede la ventana de ${windowHours} horas.`
      );
    }
  }

  const verified = problems.length === 0;

  return {
    verified,
    confidence: verified ? 100 : 0,
    reason: verified
      ? draft.authoredByEditor
        ? `Nota de redaccion propia con fuente ${source}.`
        : `Origen verificado: ${source} (${originUrl}).`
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
