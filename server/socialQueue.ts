/**
 * The scheduler and orchestrator for social distribution.
 *
 * Split from the Meta client on purpose: this file owns *policy* (which story
 * goes next, whether it is allowed to go now, what the caption and link look
 * like) while `socialMeta.ts` owns *transport*. That separation is what makes
 * the policy testable without touching the network.
 *
 * The operating rules come from the newsroom's own brief:
 *   - a one-time backlog of the 10 strongest already-published stories, one
 *     every 30 minutes, to give the Page a credible history;
 *   - then daily operation: 10 to 20 of the day's best stories, never closer
 *     together than 20 minutes.
 */
import {
  CONFIG_KEYS,
  INSTAGRAM_DAILY_HARD_LIMIT,
  SOCIAL_BACKLOG_GAP_MINUTES,
  SOCIAL_BACKLOG_MAX,
  SOCIAL_MAX_PER_DAY_MAX,
  SOCIAL_MAX_PER_DAY_MIN,
  SOCIAL_MIN_GAP_MAX,
  SOCIAL_MIN_GAP_MIN,
  parseBoundedInt,
  parseConfigFlag,
} from "../shared/sections";
import type { SocialNetwork } from "../drizzle/schema";
import { getConfigMap, type ConfigMap } from "./newsroomDb";
import { resolveModelMediaUrl } from "./mediaUrl";
import {
  AlreadyClaimedError,
  claimSocialPostOnce,
  countPostedInPhase,
  countPostedSince,
  findPublishableArticleByNumber,
  findSocialPostById,
  getClaimedArticleIds,
  getLastPostedAt,
  getRecentPostedSections,
  listBacklogCandidates,
  listDailyCandidates,
  reapStalePending,
  updateSocialPost,
  type PublishableArticle,
  type SocialPhase,
} from "./socialDb";
import { generateCaption } from "./socialHook";
import { inspectPublishableImage } from "./screenshotDetector";
import {
  getMetaCredentials,
  hasFacebookCredentials,
  hasInstagramCredentials,
  publishToFacebook,
  publishToInstagram,
} from "./socialMeta";

/** How far back the daily queue is willing to look for material. */
export const DAILY_LOOKBACK_HOURS = 48;

export type SocialSettings = {
  enabled: boolean;
  toFacebook: boolean;
  toInstagram: boolean;
  linkInComment: boolean;
  maxPerDay: number;
  minGapMinutes: number;
  backlogTarget: number;
  minRating: number;
  siteUrl: string;
};

/** Normalises the stored settings, clamping anything out of range. */
export const readSocialSettings = (config: ConfigMap): SocialSettings => ({
  enabled: parseConfigFlag(config[CONFIG_KEYS.socialEnabled], false),
  toFacebook: parseConfigFlag(config[CONFIG_KEYS.socialToFacebook], true),
  toInstagram: parseConfigFlag(config[CONFIG_KEYS.socialToInstagram], true),
  linkInComment: parseConfigFlag(config[CONFIG_KEYS.socialLinkInComment], true),
  maxPerDay: parseBoundedInt(
    config[CONFIG_KEYS.socialMaxPerDay],
    18,
    SOCIAL_MAX_PER_DAY_MIN,
    SOCIAL_MAX_PER_DAY_MAX
  ),
  minGapMinutes: parseBoundedInt(
    config[CONFIG_KEYS.socialMinGapMinutes],
    20,
    SOCIAL_MIN_GAP_MIN,
    SOCIAL_MIN_GAP_MAX
  ),
  backlogTarget: parseBoundedInt(
    config[CONFIG_KEYS.socialBacklogTarget],
    SOCIAL_BACKLOG_MAX,
    0,
    SOCIAL_BACKLOG_MAX
  ),
  minRating: parseBoundedInt(config[CONFIG_KEYS.socialMinRating], 4, 1, 5),
  siteUrl: (config[CONFIG_KEYS.socialSiteUrl] ?? "https://patriacr.com").trim(),
});

/** Canonical public URL of a story. */
export const buildArticleUrl = (siteUrl: string, slug: string): string => {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}/noticia/${slug}`;
};

export type GateDecision =
  | { allowed: true; phase: SocialPhase; waitMinutes: 0 }
  | { allowed: false; reason: string; waitMinutes: number };

/**
 * Decides whether a network may publish right now, and under which phase.
 *
 * Pure arithmetic over already-fetched counters so it can be unit tested; the
 * caller does the I/O. The backlog phase runs until its target is met, and only
 * then does the daily cap and lookback window apply.
 */
export const evaluateGate = (input: {
  settings: SocialSettings;
  network: SocialNetwork;
  backlogPosted: number;
  postedLast24h: number;
  lastPostedAt: Date | null;
  now?: Date;
}): GateDecision => {
  const { settings, network, backlogPosted, postedLast24h, lastPostedAt } = input;
  const now = input.now ?? new Date();

  if (!settings.enabled) {
    return {
      allowed: false,
      reason: "La publicación en redes está apagada en la configuración.",
      waitMinutes: 0,
    };
  }

  const inBacklog = backlogPosted < settings.backlogTarget;
  const phase: SocialPhase = inBacklog ? "backlog" : "daily";

  // Meta's own ceiling is checked first: it is a platform rule that also applies
  // during the backlog, whereas our own cap is a preference that does not.
  if (network === "instagram" && postedLast24h >= INSTAGRAM_DAILY_HARD_LIMIT) {
    return {
      allowed: false,
      reason: `Instagram no permite más de ${INSTAGRAM_DAILY_HARD_LIMIT} publicaciones en 24 horas.`,
      waitMinutes: 60,
    };
  }

  // The backlog is a fixed-size catch-up, so the daily cap does not apply to it;
  // Instagram's hard 24h ceiling still does, because Meta enforces that.
  if (!inBacklog && postedLast24h >= settings.maxPerDay) {
    return {
      allowed: false,
      reason: `Se alcanzó el tope diario de ${settings.maxPerDay} publicaciones.`,
      waitMinutes: 60,
    };
  }

  const gapMinutes = inBacklog
    ? Math.max(SOCIAL_BACKLOG_GAP_MINUTES, settings.minGapMinutes)
    : settings.minGapMinutes;

  if (lastPostedAt) {
    const elapsedMinutes = (now.getTime() - lastPostedAt.getTime()) / 60000;
    if (elapsedMinutes < gapMinutes) {
      const waitMinutes = Math.ceil(gapMinutes - elapsedMinutes);
      return {
        allowed: false,
        reason: `Faltan ${waitMinutes} minutos para respetar la separación de ${gapMinutes} minutos.`,
        waitMinutes,
      };
    }
  }

  return { allowed: true, phase, waitMinutes: 0 };
};

/**
 * Picks the next story for a network, spreading the schedule across sections.
 *
 * Ordering by rating alone had a pathological failure mode. Ratings are 4 or 5, so
 * dozens of stories tie for first place and the query's tie-break decided
 * everything: the same story was chosen tick after tick, and if publishing it
 * failed it was chosen again ten minutes later. On 5 August one story accumulated
 * fifteen attempts while a hundred others — nineteen from technology, nineteen
 * international, fourteen from sucesos — were never offered at all.
 *
 * So the pick now works in two stages: prefer a section that has *not* appeared in
 * the recent posts, and inside that section take the strongest, most recent story.
 * Rating still matters, it just no longer overrides variety.
 */
export async function pickNextArticle(options: {
  network: SocialNetwork;
  phase: SocialPhase;
  settings: SocialSettings;
  now?: Date;
}): Promise<PublishableArticle | null> {
  const { network, phase, settings } = options;
  const now = options.now ?? new Date();
  const [claimed, recentSections] = await Promise.all([
    getClaimedArticleIds(network),
    getRecentPostedSections(network, SECTION_MEMORY),
  ]);

  // Over-fetch generously: the whole point is to see every section at once rather
  // than the top of a rating-sorted list. The article table is small.
  const limit = Math.max(claimed.size + 200, 200);
  const candidates =
    phase === "backlog"
      ? await listBacklogCandidates({ minRating: settings.minRating, limit })
      : await listDailyCandidates({
          minRating: settings.minRating,
          since: new Date(now.getTime() - DAILY_LOOKBACK_HOURS * 3600_000),
          limit,
        });

  const available = candidates.filter(article => !claimed.has(article.id));
  if (available.length === 0) return null;

  // How many posts ago this section last went out; higher is staler and wins.
  // A section absent from the recent posts scores one past the window, rather
  // than Infinity — subtracting two infinities yields NaN, which silently made
  // `sort` treat every pair as equal and reinstated the original bug.
  const staleness = (section: string): number => {
    const index = recentSections.indexOf(section);
    return index === -1 ? recentSections.length : index;
  };

  return [...available].sort((a, b) => {
    const bySection = staleness(b.section) - staleness(a.section);
    if (bySection !== 0) return bySection;
    // Within the same section: editorial rating, then recency.
    if (b.rating !== a.rating) return b.rating - a.rating;
    const dateA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const dateB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    return dateB - dateA;
  })[0];
}

/**
 * How many recent posts the section rotation looks back on.
 *
 * It must cover a full cycle. With eight sections and a six-post memory, the
 * section published first drops out of the window on the seventh pick and comes up
 * again before `entretenimiento` has had a turn — a repeat inside the same cycle,
 * which is the complaint this change exists to fix. Nine gives the eighth section
 * room to be picked before anything can recur.
 */
const SECTION_MEMORY = 9;

export type PublishResult = {
  network: SocialNetwork;
  status: "posted" | "skipped" | "failed";
  articleId?: number;
  articleTitle?: string;
  phase?: SocialPhase;
  postId?: string;
  commentPosted?: boolean;
  reason?: string;
  error?: string;
};

/** Downloads the article image so the bytes can be uploaded to Meta. */
async function fetchImageBytes(imageUrl: string): Promise<{
  bytes: Buffer;
  contentType: string;
  signedUrl: string;
}> {
  const resolved = await resolveModelMediaUrl(imageUrl);
  if (!resolved) {
    throw new Error("No se pudo resolver la imagen de la nota.");
  }
  const response = await fetch(resolved);
  if (!response.ok) {
    throw new Error(`La imagen no se pudo descargar (HTTP ${response.status}).`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength === 0) {
    throw new Error("La imagen descargada está vacía.");
  }
  const header = response.headers.get("content-type") ?? "";
  // Storage serves generated images as application/octet-stream, so sniff the
  // magic bytes instead of trusting the header.
  const isPng =
    buffer.length > 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg =
    buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8;
  const contentType = isPng
    ? "image/png"
    : isJpeg
      ? "image/jpeg"
      : header.startsWith("image/")
        ? header
        : "image/jpeg";
  return { bytes: buffer, contentType, signedUrl: resolved };
}

/**
 * Publishes one story to one network, writing the ledger row before the network
 * call so an interrupted run is always visible afterwards.
 */
export async function publishArticleToNetwork(options: {
  article: PublishableArticle;
  network: SocialNetwork;
  phase: SocialPhase;
  settings: SocialSettings;
}): Promise<PublishResult> {
  const { article, network, phase, settings } = options;
  const credentials = getMetaCredentials();
  const linkUrl = buildArticleUrl(settings.siteUrl, article.slug);

  if (!article.imageUrl) {
    return {
      network,
      status: "skipped",
      articleId: article.id,
      reason: "La nota no tiene imagen.",
    };
  }

  // Last gate before the image leaves the site. A screenshot of another outlet
  // sitting on our own Page is the most damaging thing this pipeline could
  // publish, and images can reach an article through several doors (newsroom,
  // manual edit, image swap in the panel). This is the only point common to all
  // of them, so the check is repeated here even though uploads are checked too.
  const verdict = await inspectPublishableImage(article.imageUrl);
  if (verdict.isScreenshot) {
    return {
      network,
      status: "skipped",
      articleId: article.id,
      articleTitle: article.title,
      reason: `La imagen parece una captura de pantalla, no se envía a redes. ${verdict.reason}`,
    };
  }

  const { caption } = await generateCaption({
    title: article.title,
    description: article.description,
    section: article.section,
    linkInComment: settings.linkInComment,
  });

  // The database refuses a second claim for this story on this network, so this is
  // the last line of defence against a repeat post — and the only one that holds
  // even if the ledger is wrong or a row was deleted by mistake.
  let rowId: number | null;
  try {
    rowId = await claimSocialPostOnce({
      articleId: article.id,
      network,
      phase,
      status: "pending",
      hookText: caption,
      linkUrl,
      imageUrl: article.imageUrl,
      attempts: 1,
    });
  } catch (error) {
    if (error instanceof AlreadyClaimedError) {
      return {
        network,
        status: "skipped",
        articleId: article.id,
        articleTitle: article.title,
        reason: "Esta nota ya se publicó en esta red; no se repite.",
      };
    }
    throw error;
  }

  try {
    // Marks the row as published the moment Meta confirms the post. Everything
    // after this line (link comment, final bookkeeping) can fail without the
    // story ever becoming a candidate again — which is exactly what produced
    // duplicate posts on the Page.
    const recordPost = async (postId: string) => {
      if (!rowId) return;
      await updateSocialPost(rowId, {
        status: "posted",
        remotePostId: postId,
        postedAt: new Date(),
      });
    };

    const outcome =
      network === "facebook"
        ? await (async () => {
            const image = await fetchImageBytes(article.imageUrl as string);
            return publishToFacebook({
              credentials,
              caption,
              photo: {
                bytes: image.bytes,
                contentType: image.contentType,
                filename: `${article.slug.slice(0, 60)}.jpg`,
              },
              linkUrl: settings.linkInComment ? linkUrl : undefined,
              onPostCreated: recordPost,
            });
          })()
        : await (async () => {
            // Instagram needs a public URL, so sign one moments before the call.
            const image = await fetchImageBytes(article.imageUrl as string);
            return publishToInstagram({
              credentials,
              caption,
              imageUrl: image.signedUrl,
              linkUrl: settings.linkInComment ? linkUrl : undefined,
              onPostCreated: recordPost,
            });
          })();

    if (rowId) {
      await updateSocialPost(rowId, {
        status: "posted",
        remotePostId: outcome.postId,
        remoteCommentId: outcome.commentId ?? null,
        commentPosted: outcome.commentPosted,
        error: outcome.commentError ?? null,
        postedAt: new Date(),
      });
    }

    return {
      network,
      status: "posted",
      articleId: article.id,
      articleTitle: article.title,
      phase,
      postId: outcome.postId,
      commentPosted: outcome.commentPosted,
      error: outcome.commentError,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (rowId) {
      // Only demote to `failed` when nothing was published. If `recordPost`
      // already ran, the post exists on the Page and the row must stay `posted`,
      // otherwise the story returns to the pool and gets posted twice.
      const existing = await findSocialPostById(rowId);
      if (existing?.remotePostId) {
        await updateSocialPost(rowId, { error: message });
      } else {
        await updateSocialPost(rowId, { status: "failed", error: message });
      }
    }
    return {
      network,
      status: "failed",
      articleId: article.id,
      articleTitle: article.title,
      phase,
      error: message,
    };
  }
}

/**
 * One tick of the scheduler: publishes at most one story per enabled network.
 *
 * One per tick is intentional. The minimum gap is the point of the whole design,
 * so a tick that published several stories at once would defeat it, and it keeps
 * each invocation far inside the serverless request budget.
 */
export async function runSocialTick(options: {
  networks?: SocialNetwork[];
  now?: Date;
} = {}): Promise<{ results: PublishResult[]; settings: SocialSettings }> {
  const config = await getConfigMap();
  const settings = readSocialSettings(config);
  const now = options.now ?? new Date();

  const requested =
    options.networks ??
    ([
      settings.toFacebook ? "facebook" : null,
      settings.toInstagram ? "instagram" : null,
    ].filter(Boolean) as SocialNetwork[]);

  const credentials = getMetaCredentials();
  const results: PublishResult[] = [];

  for (const network of requested) {
    const ready =
      network === "facebook"
        ? hasFacebookCredentials(credentials)
        : hasInstagramCredentials(credentials);
    if (!ready) {
      results.push({
        network,
        status: "skipped",
        reason:
          network === "instagram"
            ? "Instagram no está vinculado todavía."
            : "Faltan credenciales de Facebook.",
      });
      continue;
    }

    // Rows left behind by an interrupted run would block their stories forever.
    await reapStalePending(network);

    const [backlogPosted, postedLast24h, lastPostedAt] = await Promise.all([
      countPostedInPhase(network, "backlog"),
      countPostedSince(network, new Date(now.getTime() - 24 * 3600_000)),
      getLastPostedAt(network),
    ]);

    const gate = evaluateGate({
      settings,
      network,
      backlogPosted,
      postedLast24h,
      lastPostedAt,
      now,
    });
    if (!gate.allowed) {
      results.push({ network, status: "skipped", reason: gate.reason });
      continue;
    }

    const article = await pickNextArticle({
      network,
      phase: gate.phase,
      settings,
      now,
    });
    if (!article) {
      results.push({
        network,
        status: "skipped",
        reason:
          gate.phase === "backlog"
            ? "No quedan notas del historial que cumplan el mínimo de calificación."
            : "No hay notas nuevas pendientes de publicar.",
      });
      continue;
    }

    results.push(
      await publishArticleToNetwork({
        article,
        network,
        phase: gate.phase,
        settings,
      })
    );
  }

  return { results, settings };
}

/**
 * Publishes a specific story on demand from the panel.
 *
 * `articleId` is whatever the editor typed: normally the consecutive number
 * shown on screen (#190), and the internal database id as a fallback.
 */
export async function publishArticleManually(options: {
  articleId: number;
  network: SocialNetwork;
}): Promise<PublishResult> {
  const config = await getConfigMap();
  const settings = readSocialSettings(config);
  // An interrupted run leaves a `pending` row that reserves its story forever.
  // The tick reaps those, but the manual path did not, so a story could look
  // permanently unavailable to the editor. Reap first, then resolve.
  await reapStalePending(options.network);
  const article = await findPublishableArticleByNumber(options.articleId);
  if (!article) {
    return {
      network: options.network,
      status: "failed",
      error:
        "No se encontró ninguna nota con ese número. Use el número consecutivo que aparece en el panel, por ejemplo 190.",
    };
  }
  // A manual push deliberately bypasses the gap and the cap — an editor asked
  // for it — but it is recorded under its own phase so it never eats into the
  // backlog counter.
  return publishArticleToNetwork({
    article,
    network: options.network,
    phase: "manual",
    settings,
  });
}
