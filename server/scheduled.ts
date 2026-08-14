import type { Express, Request, Response } from "express";
import { sdk } from "./_core/sdk";
import {
  CONFIG_KEYS,
  SECTION_KEYS,
  isSectionKey,
  type SectionKey,
} from "../shared/sections";
import {
  finishAutomationRun,
  getConfigMap,
  startAutomationRun,
} from "./newsroomDb";
import {
  runNewsroom,
  type NewsroomSlot,
  type SectionRunResult,
} from "./newsroom";
import { EXECUTIVE_SLOT_SECTIONS } from "./newsroom";
import { handleScheduledSocial } from "./scheduledSocial";
import { notifyOwner } from "./_core/notification";

/**
 * Each daily edition is split into two callbacks so a single invocation stays
 * well inside the 180s serverless request budget. Batch A covers the
 * Costa Rica desks, batch B the international/business/tech desks.
 */
export const SECTION_BATCHES: Record<"a" | "b", SectionKey[]> = {
  a: ["sucesos", "nacionales", "deportes", "politica"],
  b: ["internacionales", "tecnologia", "negocios", "entretenimiento"],
};

const isSlot = (value: unknown): value is NewsroomSlot =>
  value === "morning" ||
  value === "midday" ||
  value === "night" ||
  value === "executive";

const resolveSections = (raw: unknown): SectionKey[] => {
  if (raw === "a" || raw === "b") return SECTION_BATCHES[raw];
  if (Array.isArray(raw)) {
    const picked = raw.filter(
      (item): item is SectionKey =>
        typeof item === "string" && isSectionKey(item)
    );
    if (picked.length > 0) return picked;
  }
  return [...SECTION_KEYS];
};

export function newsroomNotificationPayload(input: {
  slot: NewsroomSlot;
  created: number;
  published: number;
  held: number;
  sections: SectionKey[];
}) {
  const label: Record<NewsroomSlot, string> = {
    morning: "mañana",
    midday: "mediodía",
    night: "noche",
    executive: "Ejecutivo",
    manual: "manual",
  };
  return {
    title: `PatriaCR | ${input.created} nota${input.created === 1 ? "" : "s"} nueva${input.created === 1 ? "" : "s"}`,
    content: `La edición de ${label[input.slot]} creó ${input.created} nota${input.created === 1 ? "" : "s"}. Publicadas: ${input.published}; pendientes: ${input.held}. Secciones: ${input.sections.join(", ")}.`,
  };
}

/**
 * A completed HTTP request is not necessarily a completed newsroom. Returning a
 * business-failure status keeps the Heartbeat history truthful when an upstream
 * dependency prevents one or more sections from being drafted. It deliberately
 * uses 424 rather than a retryable 5xx, because the next scheduled edition can
 * retry safely without immediately duplicating the sections that did succeed.
 */
export const newsroomResultHttpStatus = (
  results: Pick<SectionRunResult, "error">[]
): 200 | 424 => (results.some(result => result.error) ? 424 : 200);

/**
 * Heartbeat callback. Generates the drafts for one slot/batch and records the
 * outcome in `automation_runs` so the dashboard can show the history.
 */
export async function handleScheduledNewsroom(req: Request, res: Response) {
  let isCron = false;
  try {
    const caller = await sdk.authenticateRequest(req);
    if (!caller.isCron && caller.role !== "admin") {
      res.status(403).json({ error: "cron-or-admin-only" });
      return;
    }
    isCron = Boolean(caller.isCron);
  } catch {
    res.status(403).json({ error: "unauthenticated" });
    return;
  }

  const payload = (req.body ?? {}) as Record<string, unknown>;
  const slot: NewsroomSlot = isSlot(payload.slot) ? payload.slot : "morning";
  // The executive round has a fixed, narrow beat regardless of what the caller
  // passes, so it always writes into Política/Nacionales.
  const sections =
    slot === "executive"
      ? EXECUTIVE_SLOT_SECTIONS
      : resolveSections(payload.batch ?? payload.sections);

  const config = await getConfigMap();
  if ((config[CONFIG_KEYS.automationEnabled] ?? "true") !== "true") {
    res.json({ skipped: true, reason: "automation disabled" });
    return;
  }

  const configured = Number(config[CONFIG_KEYS.automationPerSection] ?? 3);
  const perSection =
    slot === "executive"
      ? 1
      : Number.isFinite(configured) && configured > 0
        ? Math.min(configured, 3)
        : 3;

  const runId = await startAutomationRun(slot);
  try {
    // `withImages` is deliberately NOT passed: the scheduled round used to force
    // it to true, which overrode the stored preference and kept illustrating every
    // note after the editor turned it off. Omitting it lets runNewsroom read
    // `imageGenerationEnabled` from the configuration, which is the single place
    // that decision belongs.
    const { results, created, published, held, skipped } = await runNewsroom({
      slot,
      sections,
      perSection,
    });
    const failures = results.filter(item => item.error);
    if (runId) {
      await finishAutomationRun(runId, {
        status:
          failures.length === 0
            ? "success"
            : failures.length === results.length
              ? "failed"
              : "partial",
        articlesCreated: created,
        sectionsProcessed: results.length,
        detail: JSON.stringify(results),
      });
    }
    // Las corridas iniciadas desde el panel no deben producir un aviso. Solo
    // notificamos al propietario después de que un cron real cree contenido.
    if (isCron && created > 0) {
      const delivered = await notifyOwner(
        newsroomNotificationPayload({
          slot,
          created,
          published,
          held,
          sections,
        })
      );
      if (!delivered) {
        console.warn("[scheduled] No se pudo entregar la notificación de noticias");
      }
    }
    const httpStatus = newsroomResultHttpStatus(results);
    res.status(httpStatus).json({
      ok: httpStatus === 200,
      slot,
      sections,
      created,
      published,
      held,
      skipped,
      results,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (runId) {
      await finishAutomationRun(runId, {
        status: "failed",
        articlesCreated: 0,
        sectionsProcessed: 0,
        detail: message,
      });
    }
    console.error("[scheduled] Newsroom run failed:", message);
    res.status(500).json({ ok: false, error: message });
  }
}

/** Mounts the scheduled callbacks. Paths must live under `/api/scheduled/`. */
export function registerScheduledRoutes(app: Express) {
  app.post("/api/scheduled/newsroom", handleScheduledNewsroom);
  app.post("/api/scheduled/social", handleScheduledSocial);
}
