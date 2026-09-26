import {
  type SQL,
  and,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  like,
  lt,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  articles,
  automationRuns,
  contactMessages,
  siteConfig,
  subscribers,
  type InsertArticle,
  type InsertContactMessage,
  type InsertSubscriber,
} from "../drizzle/schema";
import {
  CONFIG_DEFAULTS,
  SECTION_KEYS,
  expiryCutoff,
  slugify,
  type ArticleStatus,
  type ConfigKey,
  type SectionKey,
} from "../shared/sections";
import { normalizeEmail } from "../shared/editorAccess";
import { getDb, listEditorialTeam } from "./db";

/** Thrown when a query runs without a configured database. */
const requireDb = async () => {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db;
};

/* -------------------------------------------------------------------------- */
/*                                   Config                                   */
/* -------------------------------------------------------------------------- */

export type ConfigMap = Record<string, string>;

/** Reads every stored setting merged over the defaults. */
export async function getConfigMap(): Promise<ConfigMap> {
  const merged: ConfigMap = { ...CONFIG_DEFAULTS };
  const db = await getDb();
  if (!db) return merged;
  const rows = await db.select().from(siteConfig);
  for (const row of rows) {
    if (row.configValue !== null && row.configValue !== undefined) {
      merged[row.configKey] = row.configValue;
    }
  }
  return merged;
}

export async function getConfigValue(key: ConfigKey): Promise<string> {
  const map = await getConfigMap();
  return map[key] ?? "";
}

/** Upserts a batch of settings in a single pass. */
export async function setConfigValues(values: ConfigMap): Promise<void> {
  const db = await requireDb();
  const entries = Object.entries(values);
  if (entries.length === 0) return;
  for (const [configKey, configValue] of entries) {
    await db
      .insert(siteConfig)
      .values({ configKey, configValue })
      .onDuplicateKeyUpdate({ set: { configValue } });
  }
}

/* -------------------------------------------------------------------------- */
/*                                  Articles                                  */
/* -------------------------------------------------------------------------- */

/**
 * Produces a slug that is unique across the articles table by appending an
 * incrementing suffix when the base slug is already taken.
 */
export async function buildUniqueSlug(
  title: string,
  ignoreId?: number
): Promise<string> {
  const base = slugify(title) || `nota-${Date.now()}`;
  const db = await getDb();
  if (!db) return base;

  const rows = await db
    .select({ slug: articles.slug, id: articles.id })
    .from(articles)
    .where(like(articles.slug, `${base}%`));

  const taken = new Set(
    rows.filter(row => row.id !== ignoreId).map(row => row.slug)
  );
  if (!taken.has(base)) return base;

  for (let i = 2; i < 200; i++) {
    const candidate = `${base}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`;
}

export async function insertArticle(values: InsertArticle) {
  const db = await requireDb();
  // `id` is a TiDB autoincrement key allocated in per-node caches, so it jumps
  // in large steps (1, 30001, 60001...). Editors reference stories by a short
  // consecutive number instead, assigned here as MAX(numeroNota) + 1.
  const [maxRow] = await db
    .select({ max: sql<number | null>`max(${articles.numeroNota})` })
    .from(articles);
  const numeroNota = Number(maxRow?.max ?? 0) + 1;
  const result = await db
    .insert(articles)
    .values({ ...values, numeroNota })
    .$returningId();
  return result[0]?.id;
}

export async function updateArticle(
  id: number,
  values: Partial<InsertArticle>
) {
  const db = await requireDb();
  await db.update(articles).set(values).where(eq(articles.id, id));
}

export async function deleteArticle(id: number) {
  const db = await requireDb();
  await db.delete(articles).where(eq(articles.id, id));
}

export async function getArticleById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(articles)
    .where(eq(articles.id, id))
    .limit(1);
  return rows[0];
}

export async function getArticleBySlug(slug: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(articles)
    .where(eq(articles.slug, slug))
    .limit(1);
  return rows[0];
}

export async function incrementArticleViews(id: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(articles)
    .set({ views: sql`${articles.views} + 1` })
    .where(eq(articles.id, id));
}

/** Public listing: only published stories, newest and best-rated first. */
export async function listPublishedArticles(options: {
  section?: SectionKey;
  limit?: number;
  offset?: number;
  orderBy?: "rating" | "date";
  /**
   * Hides stories older than N days. Nothing is deleted: older coverage stays
   * reachable through the public archive.
   */
  maxAgeDays?: number;
}) {
  const db = await getDb();
  if (!db) return [];
  const {
    section,
    limit = 20,
    offset = 0,
    orderBy = "date",
    maxAgeDays,
  } = options;

  const filters = [eq(articles.status, "published")];
  if (section) filters.push(eq(articles.section, section));
  if (maxAgeDays && maxAgeDays > 0) {
    filters.push(gte(articles.publishedAt, expiryCutoff(maxAgeDays)));
  }
  const where = and(...filters);

  const order =
    orderBy === "rating"
      ? [desc(articles.rating), desc(articles.publishedAt), desc(articles.id)]
      : [desc(articles.publishedAt), desc(articles.id)];

  return db
    .select()
    .from(articles)
    .where(where)
    .orderBy(...order)
    .limit(limit)
    .offset(offset);
}

export async function countPublishedArticles(
  section?: SectionKey,
  maxAgeDays?: number
) {
  const db = await getDb();
  if (!db) return 0;
  const filters = [eq(articles.status, "published")];
  if (section) filters.push(eq(articles.section, section));
  if (maxAgeDays && maxAgeDays > 0) {
    filters.push(gte(articles.publishedAt, expiryCutoff(maxAgeDays)));
  }
  const rows = await db
    .select({ total: sql<number>`count(*)` })
    .from(articles)
    .where(and(...filters));
  return Number(rows[0]?.total ?? 0);
}

/** Related stories from the same section, excluding the current article. */
export async function listRelatedArticles(
  section: SectionKey,
  excludeId: number,
  limit = 4
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(articles)
    .where(
      and(
        eq(articles.status, "published"),
        eq(articles.section, section),
        ne(articles.id, excludeId)
      )
    )
    .orderBy(desc(articles.rating), desc(articles.publishedAt))
    .limit(limit);
}

/** Most viewed published stories of the recent period. */
export async function listTrendingArticles(limit = 6, maxAgeDays?: number) {
  const db = await getDb();
  if (!db) return [];
  const filters = [eq(articles.status, "published")];
  if (maxAgeDays && maxAgeDays > 0) {
    filters.push(gte(articles.publishedAt, expiryCutoff(maxAgeDays)));
  }
  return db
    .select()
    .from(articles)
    .where(and(...filters))
    .orderBy(desc(articles.views), desc(articles.rating))
    .limit(limit);
}

/**
 * Archive listing ("Noticias Pasadas"): published stories that already rolled
 * off the section listings. Nothing is ever deleted, so this view is the
 * permanent home of past coverage.
 */
export async function listArchivedArticles(options: {
  olderThanDays: number;
  section?: SectionKey;
  /** Per-section windows keep low-frequency desks out of the archive longer. */
  expiryDaysBySection?: Partial<Record<SectionKey, number>>;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return [];
  const {
    olderThanDays,
    section,
    expiryDaysBySection,
    limit = 40,
    offset = 0,
  } = options;
  const filters = [eq(articles.status, "published")];
  if (section) {
    filters.push(eq(articles.section, section));
    filters.push(lt(articles.publishedAt, expiryCutoff(olderThanDays)));
  } else if (expiryDaysBySection) {
    const perSection: SQL[] = SECTION_KEYS.map(
      sectionKey =>
        and(
          eq(articles.section, sectionKey),
          lt(
            articles.publishedAt,
            expiryCutoff(expiryDaysBySection[sectionKey] ?? olderThanDays)
          )
        ) as SQL
    );
    filters.push(or(...perSection) as SQL);
  } else {
    filters.push(lt(articles.publishedAt, expiryCutoff(olderThanDays)));
  }
  return db
    .select()
    .from(articles)
    .where(and(...filters))
    .orderBy(desc(articles.publishedAt), desc(articles.id))
    .limit(limit)
    .offset(offset);
}

export async function countArchivedArticles(
  olderThanDays: number,
  section?: SectionKey,
  expiryDaysBySection?: Partial<Record<SectionKey, number>>
) {
  const db = await getDb();
  if (!db) return 0;
  const filters = [eq(articles.status, "published")];
  if (section) {
    filters.push(eq(articles.section, section));
    filters.push(lt(articles.publishedAt, expiryCutoff(olderThanDays)));
  } else if (expiryDaysBySection) {
    const perSection: SQL[] = SECTION_KEYS.map(
      sectionKey =>
        and(
          eq(articles.section, sectionKey),
          lt(
            articles.publishedAt,
            expiryCutoff(expiryDaysBySection[sectionKey] ?? olderThanDays)
          )
        ) as SQL
    );
    filters.push(or(...perSection) as SQL);
  } else {
    filters.push(lt(articles.publishedAt, expiryCutoff(olderThanDays)));
  }
  const rows = await db
    .select({ total: sql<number>`count(*)` })
    .from(articles)
    .where(and(...filters));
  return Number(rows[0]?.total ?? 0);
}

/** Admin listing with status/section filters and págination. */
/**
 * Public full-text-ish search over published stories. Matching happens on the
 * headline first (that is what readers type), then on the standfirst and body
 * so a query like "puertos" still finds a story whose title says "logística".
 * Results are ranked by where the match landed: title hits come first.
 */
export async function searchPublishedArticles(options: {
  query: string;
  section?: SectionKey;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return { items: [], total: 0 };

  const term = options.query.trim();
  if (!term) return { items: [], total: 0 };

  const { section, limit = 20, offset = 0 } = options;
  const pattern = `%${term}%`;

  const filters = [
    eq(articles.status, "published"),
    or(
      like(articles.title, pattern),
      like(articles.description, pattern),
      like(articles.body, pattern)
    )!,
  ];
  if (section) filters.push(eq(articles.section, section));
  const where = and(...filters);

  // Title matches outrank standfirst matches, which outrank body-only matches.
  const relevance = sql<number>`(
    case when ${articles.title} like ${pattern} then 3
         when ${articles.description} like ${pattern} then 2
         else 1 end
  )`;

  const items = await db
    .select()
    .from(articles)
    .where(where)
    .orderBy(desc(relevance), desc(articles.publishedAt), desc(articles.id))
    .limit(limit)
    .offset(offset);

  const totalRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(articles)
    .where(where);

  return { items, total: Number(totalRows[0]?.total ?? 0) };
}

/** Counts published stories per section for a given search term. */
export async function countSearchMatchesBySection(query: string) {
  const db = await getDb();
  if (!db) return {} as Record<string, number>;
  const term = query.trim();
  if (!term) return {} as Record<string, number>;
  const pattern = `%${term}%`;

  const rows = await db
    .select({ section: articles.section, total: sql<number>`count(*)` })
    .from(articles)
    .where(
      and(
        eq(articles.status, "published"),
        or(
          like(articles.title, pattern),
          like(articles.description, pattern),
          like(articles.body, pattern)
        )!
      )
    )
    .groupBy(articles.section);

  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.section] = Number(row.total);
  return counts;
}

/** An editorial assignee is already authorised to use the newsroom dashboard. */
export type EditorialAssignee = {
  email: string;
  name: string | null;
};

/**
 * Returns the people who can be selected as responsible for a story.
 *
 * The configured editorial allow-list is included even before a colleague has
 * signed in for the first time. Existing database administrators are also
 * included so a manually promoted editor does not disappear from assignments.
 * This list is deliberately separate from access management: selecting an
 * email never creates an account or changes a user's role.
 */
export async function listEditorialAssignees(): Promise<EditorialAssignee[]> {
  return listEditorialTeam();
}

/** Confirms that a normalized address can receive an editorial assignment. */
export async function isEditorialAssigneeEmail(
  email: string | null | undefined
): Promise<boolean> {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const assignees = await listEditorialAssignees();
  return assignees.some(assignee => assignee.email === normalized);
}

export async function listArticlesForAdmin(options: {
  status?: ArticleStatus;
  section?: SectionKey;
  origin?: "auto" | "manual";
  /** Exact email of the responsible editor. */
  assignee?: string;
  /** Stories with no responsible editor assigned. */
  unassigned?: boolean;
  search?: string;
  /** Inclusive lower bound on the creation date. */
  from?: Date;
  /** Inclusive upper bound on the creation date. */
  to?: Date;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return { items: [], total: 0 };
  const {
    status,
    section,
    origin,
    assignee,
    unassigned,
    search,
    from,
    to,
    limit = 25,
    offset = 0,
  } = options;

  const filters = [];
  if (status) filters.push(eq(articles.status, status));
  if (section) filters.push(eq(articles.section, section));
  if (origin) filters.push(eq(articles.origin, origin));
  if (assignee)
    filters.push(eq(articles.assignedToEmail, normalizeEmail(assignee)));
  if (unassigned) filters.push(isNull(articles.assignedToEmail));
  if (from) filters.push(gte(articles.createdAt, from));
  if (to) filters.push(lte(articles.createdAt, to));
  if (search && search.trim()) {
    filters.push(
      or(
        like(articles.title, `%${search.trim()}%`),
        like(articles.description, `%${search.trim()}%`)
      )
    );
  }
  const where = filters.length > 0 ? and(...filters) : undefined;

  const items = await db
    .select()
    .from(articles)
    .where(where)
    .orderBy(desc(articles.createdAt), desc(articles.id))
    .limit(limit)
    .offset(offset);

  const totalRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(articles)
    .where(where);

  return { items, total: Number(totalRows[0]?.total ?? 0) };
}

/**
 * Restricted work queue for an editor. The email predicate is applied in the
 * database, rather than filtered after fetching, so another editor's notes can
 * never travel across the API boundary.
 */
export async function listArticlesAssignedToEditor(options: {
  email: string;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return { items: [], total: 0 };
  const email = normalizeEmail(options.email);
  if (!email) return { items: [], total: 0 };
  const limit = options.limit ?? 50;
  const offset = options.offset ?? 0;
  const where = eq(articles.assignedToEmail, email);

  const [items, totalRows] = await Promise.all([
    db
      .select()
      .from(articles)
      .where(where)
      .orderBy(desc(articles.updatedAt), desc(articles.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)` })
      .from(articles)
      .where(where),
  ]);

  return { items, total: Number(totalRows[0]?.total ?? 0) };
}

/** Aggregated counters for the dashboard overview. */
export async function getAdminStats() {
  const db = await getDb();
  if (!db) {
    return {
      pending: 0,
      semiApproved: 0,
      worked: 0,
      published: 0,
      rejected: 0,
      subscribers: 0,
      unreadMessages: 0,
      publishedToday: 0,
    };
  }

  const statusRows = await db
    .select({ status: articles.status, total: sql<number>`count(*)` })
    .from(articles)
    .groupBy(articles.status);

  const byStatus = new Map(
    statusRows.map(row => [row.status, Number(row.total)])
  );

  const subsRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(subscribers)
    .where(eq(subscribers.status, "active"));

  const msgRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(contactMessages)
    .where(sql`${contactMessages.readAt} is null`);

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(articles)
    .where(
      and(
        eq(articles.status, "published"),
        gt(articles.publishedAt, startOfDay)
      )
    );

  return {
    pending: byStatus.get("pending") ?? 0,
    semiApproved: byStatus.get("semiaprobada") ?? 0,
    worked: byStatus.get("trabajada") ?? 0,
    published: byStatus.get("published") ?? 0,
    rejected: byStatus.get("rejected") ?? 0,
    subscribers: Number(subsRows[0]?.total ?? 0),
    unreadMessages: Number(msgRows[0]?.total ?? 0),
    publishedToday: Number(todayRows[0]?.total ?? 0),
  };
}

/**
 * Titles published recently per section — fed to the LLM so it does not
 * regenerate stories that are already on the site.
 */
export async function listRecentTitles(limitPerSection = 12) {
  const db = await getDb();
  if (!db) return {} as Record<SectionKey, string[]>;

  const rows = await db
    .select({
      section: articles.section,
      title: articles.title,
      createdAt: articles.createdAt,
    })
    .from(articles)
    .where(inArray(articles.section, [...SECTION_KEYS]))
    .orderBy(desc(articles.createdAt))
    .limit(limitPerSection * SECTION_KEYS.length);

  const grouped = {} as Record<SectionKey, string[]>;
  for (const key of SECTION_KEYS) grouped[key] = [];
  for (const row of rows) {
    const bucket = grouped[row.section as SectionKey];
    if (bucket && bucket.length < limitPerSection) bucket.push(row.title);
  }
  return grouped;
}

/* -------------------------------------------------------------------------- */
/*                                Subscribers                                 */
/* -------------------------------------------------------------------------- */

export async function addSubscriber(values: InsertSubscriber) {
  const db = await requireDb();
  await db
    .insert(subscribers)
    .values(values)
    .onDuplicateKeyUpdate({
      set: { status: "active", source: values.source ?? "popup" },
    });
}

export async function listSubscribers(limit = 200, offset = 0) {
  const db = await getDb();
  if (!db) return { items: [], total: 0 };
  const items = await db
    .select()
    .from(subscribers)
    .orderBy(desc(subscribers.createdAt))
    .limit(limit)
    .offset(offset);
  const totalRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(subscribers);
  return { items, total: Number(totalRows[0]?.total ?? 0) };
}

export async function removeSubscriber(id: number) {
  const db = await requireDb();
  await db.delete(subscribers).where(eq(subscribers.id, id));
}

/* -------------------------------------------------------------------------- */
/*                              Contact messages                              */
/* -------------------------------------------------------------------------- */

export async function addContactMessage(values: InsertContactMessage) {
  const db = await requireDb();
  const result = await db.insert(contactMessages).values(values).$returningId();
  return result[0]?.id;
}

export async function listContactMessages(limit = 100, offset = 0) {
  const db = await getDb();
  if (!db) return { items: [], total: 0 };
  const items = await db
    .select()
    .from(contactMessages)
    .orderBy(desc(contactMessages.createdAt))
    .limit(limit)
    .offset(offset);
  const totalRows = await db
    .select({ total: sql<number>`count(*)` })
    .from(contactMessages);
  return { items, total: Number(totalRows[0]?.total ?? 0) };
}

export async function markContactMessageRead(id: number) {
  const db = await requireDb();
  await db
    .update(contactMessages)
    .set({ readAt: new Date() })
    .where(eq(contactMessages.id, id));
}

export async function deleteContactMessage(id: number) {
  const db = await requireDb();
  await db.delete(contactMessages).where(eq(contactMessages.id, id));
}

/* -------------------------------------------------------------------------- */
/*                              Automation runs                               */
/* -------------------------------------------------------------------------- */

export async function startAutomationRun(slot: string, cronTaskUid?: string) {
  const db = await requireDb();
  const result = await db
    .insert(automationRuns)
    .values({ slot, status: "running", scheduleCronTaskUid: cronTaskUid })
    .$returningId();
  return result[0]?.id;
}

export async function finishAutomationRun(
  id: number,
  values: {
    status: "success" | "partial" | "failed";
    articlesCreated: number;
    sectionsProcessed: number;
    detail?: string;
  }
) {
  const db = await requireDb();
  await db
    .update(automationRuns)
    .set({ ...values, finishedAt: new Date() })
    .where(eq(automationRuns.id, id));
}

export async function listAutomationRuns(limit = 20) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(automationRuns)
    .orderBy(desc(automationRuns.startedAt))
    .limit(limit);
}

/** True when a run for the same slot already happened within the window. */
export async function hasRecentRun(slot: string, withinMs: number) {
  const db = await getDb();
  if (!db) return false;
  const threshold = new Date(Date.now() - withinMs);
  const rows = await db
    .select({ id: automationRuns.id })
    .from(automationRuns)
    .where(
      and(
        eq(automationRuns.slot, slot),
        gt(automationRuns.startedAt, threshold)
      )
    )
    .limit(1);
  return rows.length > 0;
}
