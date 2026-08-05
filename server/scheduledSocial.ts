import type { Request, Response } from "express";
import { sdk } from "./_core/sdk";
import { runSocialTick } from "./socialQueue";
import { checkTokenExpiryAndNotify } from "./tokenWatch";
import type { SocialNetwork } from "../drizzle/schema";

const isNetwork = (value: unknown): value is SocialNetwork =>
  value === "facebook" || value === "instagram";

/**
 * Heartbeat callback for the social queue.
 *
 * Publishes at most one story per enabled network per call, so the cron can be
 * scheduled more often than the minimum gap without ever breaching it: the gate
 * inside `runSocialTick` is what enforces the spacing, not the cron cadence.
 * That makes the handler naturally idempotent — a retry that lands inside the
 * gap simply reports `skipped`.
 */
export async function handleScheduledSocial(req: Request, res: Response) {
  try {
    const caller = await sdk.authenticateRequest(req);
    if (!caller.isCron && caller.role !== "admin") {
      res.status(403).json({ error: "cron-or-admin-only" });
      return;
    }
  } catch {
    res.status(403).json({ error: "unauthenticated" });
    return;
  }

  try {
    const rawNetworks = (req.body as { networks?: unknown } | undefined)
      ?.networks;
    const networks = Array.isArray(rawNetworks)
      ? rawNetworks.filter(isNetwork)
      : undefined;

    const { results, settings } = await runSocialTick({
      networks: networks && networks.length > 0 ? networks : undefined,
    });

    // Piggy-backs on the existing cadence instead of adding a second cron.
    // Never allowed to fail the tick: `checkTokenExpiryAndNotify` swallows its
    // own errors and only reports what happened.
    const token = await checkTokenExpiryAndNotify();

    res.json({
      ok: true,
      enabled: settings.enabled,
      posted: results.filter(result => result.status === "posted").length,
      results,
      token: {
        level: token.status.level,
        daysLeft: token.status.daysLeft,
        notified: token.notified,
      },
    });
  } catch (error) {
    // Surfaced verbatim by the platform's Investigate flow.
    res.status(500).json({
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      context: { url: req.originalUrl },
      timestamp: new Date().toISOString(),
    });
  }
}
