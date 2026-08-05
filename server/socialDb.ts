/**
 * Data access for the social distribution ledger.
 *
 * Every rule that keeps unattended posting safe is enforced here rather than in
 * the publisher: "never post the same story twice to the same network", "respect
 * the minimum gap", "stop at the daily cap". Keeping them in one place means the
 * cron callback, the manual button in the panel and the tests all obey the same
 * arithmetic.
 */
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  or,
  sql,
} from "drizzle-orm";

import {
  articles,
  socialPosts,
  type InsertSocialPost,
  type SocialNetwork,
} from "../drizzle/schema";
import { getDb } from "./db";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db;
}

export type SocialPhase = "backlog" | "daily" | "manual";

/** Article fields the publisher needs. Deliberately narrow. */
export type PublishableArticle = {
  id: number;
  numeroNota: number | null;
  slug: string;
  title: string;
  description: string;
  section: string;
  imageUrl: string | null;
  rating: number;
  publishedAt: Date | null;
  createdAt: Date;
};

const PUBLISHABLE_COLUMNS = {
  id: articles.id,
  numeroNota: articles.numeroNota,
  slug: articles.slug,
  title: articles.title,
  description: articles.description,
  section: articles.section,
  imageUrl: articles.imageUrl,
  rating: articles.rating,
  publishedAt: articles.publishedAt,
  createdAt: articles.createdAt,
} as const;

/**
 * Ids already spoken for on a network — posted, in flight, or deliberately
 * skipped.
 *
 * `failed` rows count too when they carry a `remotePostId`: the post reached the
 * Page and only the bookkeeping afterwards broke, so re-offering the story would
 * publish it twice. That is precisely what happened on 5 August, when the same
 * three stories went out every ten minutes for three hours.
 *
 * A `failed` row with no post id is still released, so a genuine Meta outage does
 * not permanently burn a story.
 */
export async function getClaimedArticleIds(
  network: SocialNetwork
): Promise<Set<number>> {
  const db = await getDb();
  if (!db) return new Set();
  const rows = await db
    .select({
      articleId: socialPosts.articleId,
      status: socialPosts.status,
      remotePostId: socialPosts.remotePostId,
    })
    .from(socialPosts)
    .where(
      and(
        eq(socialPosts.network, network),
        inArray(socialPosts.status, ["posted", "pending", "skipped", "failed"])
      )
    );
  return new Set(
    rows
      .filter(
        row =>
          row.status !== "failed" ||
          (row.remotePostId ?? "").trim().length > 0
      )
      .map(row => row.articleId)
  );
}

/**
 * The most recent post that actually reached the network, used for the gap check.
 *
 * Any row with a `postedAt` counts, whatever its final status: a post whose
 * follow-up bookkeeping failed still occupied the Page at that minute, and
 * ignoring it let the scheduler fire again immediately.
 */
export async function getLastPostedAt(
  network: SocialNetwork
): Promise<Date | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select({ postedAt: socialPosts.postedAt })
    .from(socialPosts)
    .where(
      and(
        eq(socialPosts.network, network),
        isNotNull(socialPosts.postedAt)
      )
    )
    .orderBy(desc(socialPosts.postedAt))
    .limit(1);
  return rows[0]?.postedAt ?? null;
}

/** Successful posts on a network within a rolling window ending now. */
export async function countPostedSince(
  network: SocialNetwork,
  since: Date
): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ total: sql<number>`count(*)` })
    .from(socialPosts)
    .where(
      and(
        eq(socialPosts.network, network),
        eq(socialPosts.status, "posted"),
        gte(socialPosts.postedAt, since)
      )
    );
  return Number(rows[0]?.total ?? 0);
}

/** Successful posts recorded for a phase, so the backlog can be capped. */
export async function countPostedInPhase(
  network: SocialNetwork,
  phase: SocialPhase
): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ total: sql<number>`count(*)` })
    .from(socialPosts)
    .where(
      and(
        eq(socialPosts.network, network),
        eq(socialPosts.phase, phase),
        eq(socialPosts.status, "posted")
      )
    );
  return Number(rows[0]?.total ?? 0);
}

/**
 * Candidates for the one-time backlog load: already published stories, oldest
 * first is *not* what we want here — the backlog should lead with the strongest
 * material, so ordering is by editorial rating and then recency.
 */
export async function listBacklogCandidates(options: {
  minRating: number;
  limit: number;
}): Promise<PublishableArticle[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select(PUBLISHABLE_COLUMNS)
    .from(articles)
    .where(
      and(
        eq(articles.status, "published"),
        isNotNull(articles.imageUrl),
        gte(articles.rating, options.minRating)
      )
    )
    .orderBy(desc(articles.rating), desc(articles.publishedAt))
    .limit(options.limit);
  return rows as PublishableArticle[];
}

/**
 * Candidates for the ongoing daily operation: published stories from the recent
 * window, strongest first. `since` keeps the queue from reaching back into the
 * archive once the backlog phase is over.
 */
export async function listDailyCandidates(options: {
  minRating: number;
  since: Date;
  limit: number;
}): Promise<PublishableArticle[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select(PUBLISHABLE_COLUMNS)
    .from(articles)
    .where(
      and(
        eq(articles.status, "published"),
        isNotNull(articles.imageUrl),
        gte(articles.rating, options.minRating),
        gte(articles.publishedAt, options.since)
      )
    )
    .orderBy(desc(articles.rating), desc(articles.publishedAt))
    .limit(options.limit);
  return rows as PublishableArticle[];
}

/** Loads one article for a manual, editor-triggered post. */
export async function getPublishableArticle(
  id: number
): Promise<PublishableArticle | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select(PUBLISHABLE_COLUMNS)
    .from(articles)
    .where(eq(articles.id, id))
    .limit(1);
  return (rows[0] as PublishableArticle | undefined) ?? null;
}

/**
 * Resolves the number an editor actually sees on screen.
 *
 * The panel lists stories by `numeroNota` (1, 2, 3...) because TiDB's
 * autoincrement `id` jumps in blocks per node (1, 30001, 60001...). Editors
 * therefore type the consecutive number, so the manual publish button has to
 * accept it, falling back to `id` so internal links keep working.
 */
export async function findPublishableArticleByNumber(
  value: number
): Promise<PublishableArticle | null> {
  const db = await getDb();
  if (!db) return null;
  const byNumero = await db
    .select(PUBLISHABLE_COLUMNS)
    .from(articles)
    .where(eq(articles.numeroNota, value))
    .limit(1);
  if (byNumero[0]) return byNumero[0] as PublishableArticle;
  return getPublishableArticle(value);
}

/**
 * Stories an editor can push right now: published, with an image, and not
 * already claimed on the given network. Powers the picker beside the manual
 * publish button so nobody has to guess a number.
 *
 * Ordered by publication date, newest first — deliberately *not* by rating like
 * the automated queues. When an editor reaches for the manual button they are
 * almost always pushing something that just went up; sorting by rating buried
 * recent stories behind dozens of older five-star ones and made them look
 * unpublishable. `search` accepts a consecutive number or words from the
 * headline so any story in the archive is still reachable.
 */
export async function listManualCandidates(options: {
  network: SocialNetwork;
  limit?: number;
  search?: string;
}): Promise<PublishableArticle[]> {
  const db = await getDb();
  if (!db) return [];
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const claimed = await getClaimedArticleIds(options.network);
  const term = options.search?.trim() ?? "";
  const asNumber = Number.parseInt(term, 10);
  const numberFilter =
    term.length > 0 && Number.isFinite(asNumber)
      ? or(eq(articles.numeroNota, asNumber), eq(articles.id, asNumber))
      : undefined;
  const textFilter =
    term.length > 1 ? like(articles.title, `%${term}%`) : undefined;
  const searchFilter =
    numberFilter && textFilter
      ? or(numberFilter, textFilter)
      : (numberFilter ?? textFilter);
  const rows = await db
    .select(PUBLISHABLE_COLUMNS)
    .from(articles)
    .where(
      and(
        eq(articles.status, "published"),
        isNotNull(articles.imageUrl),
        ...(searchFilter ? [searchFilter] : [])
      )
    )
    .orderBy(desc(articles.publishedAt), desc(articles.numeroNota))
    .limit(limit + claimed.size);
  return (rows as PublishableArticle[])
    .filter(row => !claimed.has(row.id))
    .slice(0, limit);
}

/**
 * Claims a story for a network *before* the network call happens, so a crash
 * mid-publish leaves a `pending` row behind instead of silently allowing a
 * duplicate on the next run.
 *
 * Reading the new id is fussier than it looks. `mysql2` resolves an insert to
 * `[ResultSetHeader, null]`, so `result.insertId` is `undefined` and only
 * `result[0].insertId` holds the value. Reading the wrong one returned `null` for
 * every claim, which made every later write skip its `if (rowId)` guard in
 * silence: rows stayed `pending` with no post id, the reaper flipped them to
 * `failed`, and their stories were offered again. That is what limited the Page to
 * four posts on 5 August while one story piled up fifteen attempts.
 */
export async function claimSocialPost(
  values: InsertSocialPost
): Promise<number | null> {
  const db = await requireDb();
  const result = await db.insert(socialPosts).values(values);
  return readInsertId(result);
}

/**
 * Thrown when the unique constraint rejects a second claim for the same story on
 * the same network. Not an error condition: it means the protection worked, so
 * callers should skip the story rather than report a failure.
 */
export class AlreadyClaimedError extends Error {
  constructor(articleId: number, network: string) {
    super(
      `La nota ${articleId} ya tiene una publicación registrada en ${network}.`
    );
    this.name = "AlreadyClaimedError";
  }
}

/** True when a driver error is a duplicate-key rejection. */
export const isDuplicateKeyError = (error: unknown): boolean => {
  const candidate = error as { code?: string; errno?: number } | null;
  if (candidate?.code === "ER_DUP_ENTRY" || candidate?.errno === 1062) {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /duplicate entry|ER_DUP_ENTRY|1062/i.test(message);
};

/**
 * Claims a story, turning the unique-constraint rejection into a typed signal.
 *
 * The publish path must never treat "already published" as a transient failure:
 * doing so is what fed stories back into the queue and put the same note on the
 * Page twice.
 */
export async function claimSocialPostOnce(
  values: InsertSocialPost
): Promise<number | null> {
  try {
    return await claimSocialPost(values);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AlreadyClaimedError(values.articleId, String(values.network));
    }
    throw error;
  }
}

/**
 * Pulls the auto-increment id out of a Drizzle/mysql2 insert result, accepting
 * either shape: the header itself or the `[header, null]` tuple it actually
 * resolves to. Also tolerates the string form some drivers use for big ids.
 */
export function readInsertId(result: unknown): number | null {
  const header = Array.isArray(result) ? result[0] : result;
  const raw = (header as { insertId?: unknown } | null)?.insertId;
  const id = typeof raw === "string" ? Number(raw) : raw;
  return typeof id === "number" && Number.isFinite(id) && id > 0 ? id : null;
}

/** Records the outcome of a publish attempt. */
export async function updateSocialPost(
  id: number,
  values: Partial<InsertSocialPost>
): Promise<void> {
  const db = await requireDb();
  await db.update(socialPosts).set(values).where(eq(socialPosts.id, id));
}

/**
 * Reads back one ledger row. Used by the publish path to tell "nothing was
 * published" apart from "the post exists and only the follow-up failed", which
 * decides whether the row may be demoted to `failed`.
 */
export async function findSocialPostById(
  id: number
): Promise<{ status: string; remotePostId: string | null } | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select({
      status: socialPosts.status,
      remotePostId: socialPosts.remotePostId,
    })
    .from(socialPosts)
    .where(eq(socialPosts.id, id))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Sections of the last `count` stories that reached a network, newest first.
 *
 * Used to spread the schedule across the newsroom instead of emptying whichever
 * section happens to hold the highest-rated stories. Ordering by rating alone had
 * the Page publishing politics all evening while nineteen technology stories and
 * fourteen from sucesos waited untouched.
 */
export async function getRecentPostedSections(
  network: SocialNetwork,
  count = 6
): Promise<string[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({ section: articles.section })
    .from(socialPosts)
    .innerJoin(articles, eq(socialPosts.articleId, articles.id))
    .where(
      and(eq(socialPosts.network, network), isNotNull(socialPosts.postedAt))
    )
    .orderBy(desc(socialPosts.postedAt))
    .limit(count);
  return rows.map(row => row.section).filter(Boolean) as string[];
}

/** Ledger rows joined with their story, newest first, for the admin panel. */
export async function listSocialPosts(options: {
  limit?: number;
  offset?: number;
  network?: SocialNetwork;
} = {}) {
  const db = await getDb();
  if (!db) return [];
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const offset = Math.max(options.offset ?? 0, 0);
  const conditions = options.network
    ? eq(socialPosts.network, options.network)
    : undefined;
  const query = db
    .select({
      id: socialPosts.id,
      articleId: socialPosts.articleId,
      network: socialPosts.network,
      status: socialPosts.status,
      phase: socialPosts.phase,
      hookText: socialPosts.hookText,
      linkUrl: socialPosts.linkUrl,
      remotePostId: socialPosts.remotePostId,
      commentPosted: socialPosts.commentPosted,
      error: socialPosts.error,
      attempts: socialPosts.attempts,
      postedAt: socialPosts.postedAt,
      createdAt: socialPosts.createdAt,
      articleTitle: articles.title,
      articleSlug: articles.slug,
      articleSection: articles.section,
      articleImageUrl: articles.imageUrl,
    })
    .from(socialPosts)
    .leftJoin(articles, eq(socialPosts.articleId, articles.id))
    .orderBy(desc(socialPosts.createdAt))
    .limit(limit)
    .offset(offset);
  return conditions ? await query.where(conditions) : await query;
}

/** Counters shown at the top of the panel. */
export async function getSocialStats(network: SocialNetwork) {
  const db = await getDb();
  if (!db) {
    return { posted: 0, failed: 0, pending: 0, backlogPosted: 0, last24h: 0 };
  }
  const rows = await db
    .select({
      status: socialPosts.status,
      phase: socialPosts.phase,
      total: sql<number>`count(*)`,
    })
    .from(socialPosts)
    .where(eq(socialPosts.network, network))
    .groupBy(socialPosts.status, socialPosts.phase);

  let posted = 0;
  let failed = 0;
  let pending = 0;
  let backlogPosted = 0;
  for (const row of rows) {
    const total = Number(row.total ?? 0);
    if (row.status === "posted") {
      posted += total;
      if (row.phase === "backlog") backlogPosted += total;
    } else if (row.status === "failed") {
      failed += total;
    } else if (row.status === "pending") {
      pending += total;
    }
  }
  const last24h = await countPostedSince(
    network,
    new Date(Date.now() - 24 * 60 * 60 * 1000)
  );
  return { posted, failed, pending, backlogPosted, last24h };
}

/**
 * Clears rows abandoned in `pending` by an interrupted run so their stories can
 * be attempted again. Anything older than the timeout is considered dead.
 *
 * Rows that already carry a `remotePostId` are left alone: the post is on the
 * Page, so releasing the story would publish it a second time.
 */
export async function reapStalePending(
  network: SocialNetwork,
  olderThanMs = 15 * 60 * 1000
): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const cutoff = new Date(Date.now() - olderThanMs);
  const stale = await db
    .select({ id: socialPosts.id })
    .from(socialPosts)
    .where(
      and(
        eq(socialPosts.network, network),
        eq(socialPosts.status, "pending"),
        isNull(socialPosts.remotePostId)
      )
    );
  if (stale.length === 0) return 0;
  const result = await db
    .update(socialPosts)
    .set({ status: "failed", error: "Publicación interrumpida; se reintentará" })
    .where(
      and(
        eq(socialPosts.network, network),
        eq(socialPosts.status, "pending"),
        isNull(socialPosts.remotePostId),
        sql`${socialPosts.createdAt} < ${cutoff}`
      )
    );
  // Same tuple shape as inserts, so unwrap before reading the count.
  return readAffectedRows(result);
}

/** Counterpart of `readInsertId` for updates and deletes. */
export function readAffectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  const raw = (header as { affectedRows?: unknown } | null)?.affectedRows;
  const count = typeof raw === "string" ? Number(raw) : raw;
  return typeof count === "number" && Number.isFinite(count) ? count : 0;
}
