import {
  boolean,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "editor", "admin"])
    .default("user")
    .notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Email allow-list administered by the owner for the restricted editorial desk.
 *
 * A row grants the `editor` role when its holder signs in through Manus OAuth.
 * It does not create an account or store a password: the user still authenticates
 * with their own Manus account and is matched by its verified email address.
 */
export const editorialAccess = mysqlTable("editorialAccess", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type EditorialAccess = typeof editorialAccess.$inferSelect;

/** Editorial sections of the portal. */
export const SECTION_VALUES = [
  "sucesos",
  "nacionales",
  "deportes",
  "internacionales",
  "tecnologia",
  "politica",
  "entretenimiento",
  "negocios",
] as const;

/**
 * News articles. `rating` (1-5) is an INTERNAL editorial score used only to
 * order the homepage; it is never exposed on the public site.
 */
export const articles = mysqlTable(
  "articles",
  {
    id: int("id").autoincrement().primaryKey(),
    /**
     * Consecutive, human-facing article number (1, 2, 3...). The `id` column is
     * an autoincrement surrogate key and TiDB allocates it in per-node caches,
     * which produces large gaps (1, 30001, 60001...). Editors need a short,
     * predictable reference, so this counter is assigned explicitly on insert as
     * `MAX(numeroNota) + 1`. Never used for routing or relations.
     */
    numeroNota: int("numeroNota"),
    /** URL-safe unique identifier derived from the title. */
    slug: varchar("slug", { length: 220 }).notNull().unique(),
    title: varchar("title", { length: 300 }).notNull(),
    /** Short summary / lede shown in listings. */
    description: text("description").notNull(),
    /** Full article body in markdown. */
    body: text("body").notNull(),
    imageUrl: text("imageUrl"),
    /** Wide desktop derivative for the main lead without replacing the original. */
    imageHeroUrl: text("imageHeroUrl"),
    /** Compact derivative for cards and list entries. */
    imageCardUrl: text("imageCardUrl"),
    /** Smaller lead derivative served to mobile readers. */
    imageMobileUrl: text("imageMobileUrl"),
    imagePrompt: text("imagePrompt"),
    /**
     * Provenance of the cover image. `free-photo` means a genuine freely
     * licensed photograph of the person the story is about; `generated` means an
     * AI illustration of the context with no identifiable faces. Named people
     * must never get a synthetic portrait, so this column records which path was
     * taken and lets an editor audit it.
     */
    imageSource: mysqlEnum("imageSource", ["free-photo", "generated"]),
    /** Attribution line required by the photo license, rendered under the image. */
    imageCredit: varchar("imageCredit", { length: 400 }),
    /** License id of the photograph, e.g. "CC BY-SA 4.0" or "Public domain". */
    imageLicense: varchar("imageLicense", { length: 120 }),
    /** Commons file page, so the license can be verified by hand. */
    imageSourceUrl: text("imageSourceUrl"),
    /**
     * Publishable video for the story, uploaded by an editor. Only media the
     * editor explicitly marks as publishable ever lands here: the screenshots
     * and videos ingested as *evidence* of the source are used to read the facts
     * and are never written to this column or to `imageUrl`.
     */
    videoUrl: text("videoUrl"),
    /** Public Facebook or Instagram post embedded as related editorial context. */
    relatedSocialUrl: text("relatedSocialUrl"),
    section: mysqlEnum("section", SECTION_VALUES).notNull(),
    /** Internal editorial score 1-5 driving homepage placement. */
    rating: int("rating").default(3).notNull(),
    status: mysqlEnum("status", [
      "pending",
      "semiaprobada",
      "trabajada",
      "published",
      "rejected",
    ])
      .default("pending")
      .notNull(),
    /** Correo del editor responsable de trabajar esta nota; no concede acceso. */
    assignedToEmail: varchar("assignedToEmail", { length: 320 }),
    /** Momento en que se asignó la responsabilidad editorial actual. */
    assignedAt: timestamp("assignedAt"),
    /** "auto" for AI-generated drafts, "manual" for editor-authored ones. */
    origin: mysqlEnum("origin", ["auto", "manual"]).default("manual").notNull(),
    author: varchar("author", { length: 120 }).default("Redaccion PatriaCR"),
    /**
     * Bare domain of the outlet that reported the underlying facts, e.g.
     * "nacion.com". Rendered as a discreet "Fuente: <domain>" credit at the
     * end of the article. Never rendered as a hyperlink.
     */
    sourceName: varchar("sourceName", { length: 160 }),
    /**
     * Canonical URL of the real feed item the article was written from. Stored
     * for auditing only — it is never rendered as an outbound link — so an
     * editor can always trace a published story back to the reporting it
     * summarises.
     */
    sourceUrl: text("sourceUrl"),
    /**
     * Publication instant of that original item. This is what makes staleness
     * auditable: the newsroom refuses to write from anything older than the
     * configured freshness window, and this column proves it.
     */
    sourcePublishedAt: timestamp("sourcePublishedAt"),
    /** Comma separated tags for future filtering. */
    tags: varchar("tags", { length: 300 }),
    /**
     * Editor-approved draft for the social team. Kept separately from actual
     * network posts: it is never sent to Facebook merely by saving the article.
     */
    socialCopy: text("socialCopy"),
    views: int("views").default(0).notNull(),
    featured: boolean("featured").default(false).notNull(),
    /**
     * Outcome of the automated fact-check gate. `true` means an independent
     * verification pass confirmed the facts and the article was published
     * without human approval; `false` means it was held for review.
     */
    factChecked: boolean("factChecked").default(false).notNull(),
    /** Verifier confidence 0-100, kept so editors can audit the decision. */
    factCheckScore: int("factCheckScore"),
    /** Short Spanish explanation returned by the verifier. */
    factCheckNote: text("factCheckNote"),
    publishedAt: timestamp("publishedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    numeroNotaIdx: index("articles_numero_nota_idx").on(table.numeroNota),
    sectionStatusIdx: index("articles_section_status_idx").on(
      table.section,
      table.status
    ),
    statusRatingIdx: index("articles_status_rating_idx").on(
      table.status,
      table.rating
    ),
  })
);

export type Article = typeof articles.$inferSelect;
export type InsertArticle = typeof articles.$inferInsert;

/** Newsletter subscribers captured by the on-load popup. */
export const subscribers = mysqlTable("subscribers", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 160 }),
  /** Where the subscription came from, e.g. "popup" or "footer". */
  source: varchar("source", { length: 60 }).default("popup").notNull(),
  status: mysqlEnum("status", ["active", "unsubscribed"])
    .default("active")
    .notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Subscriber = typeof subscribers.$inferSelect;
export type InsertSubscriber = typeof subscribers.$inferInsert;

/** Messages submitted through the public contact form. */
export const contactMessages = mysqlTable("contactMessages", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  subject: varchar("subject", { length: 240 }).notNull(),
  message: text("message").notNull(),
  /** Destination inbox at the time the message was received. */
  deliveredTo: varchar("deliveredTo", { length: 320 }),
  delivered: boolean("delivered").default(false).notNull(),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ContactMessage = typeof contactMessages.$inferSelect;
export type InsertContactMessage = typeof contactMessages.$inferInsert;

/** Simple key/value store for editable site settings. */
export const siteConfig = mysqlTable("siteConfig", {
  id: int("id").autoincrement().primaryKey(),
  configKey: varchar("configKey", { length: 100 }).notNull().unique(),
  configValue: text("configValue"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type SiteConfig = typeof siteConfig.$inferSelect;
export type InsertSiteConfig = typeof siteConfig.$inferInsert;

/** Audit log for the automated newsroom runs. */
export const automationRuns = mysqlTable("automationRuns", {
  id: int("id").autoincrement().primaryKey(),
  /** morning | midday | night | manual */
  slot: varchar("slot", { length: 30 }).notNull(),
  status: mysqlEnum("status", ["running", "success", "partial", "failed"])
    .default("running")
    .notNull(),
  articlesCreated: int("articlesCreated").default(0).notNull(),
  sectionsProcessed: int("sectionsProcessed").default(0).notNull(),
  detail: text("detail"),
  scheduleCronTaskUid: varchar("schedule_cron_task_uid", { length: 65 }),
  startedAt: timestamp("startedAt").defaultNow().notNull(),
  finishedAt: timestamp("finishedAt"),
});

export type AutomationRun = typeof automationRuns.$inferSelect;
export type InsertAutomationRun = typeof automationRuns.$inferInsert;

/** Social networks PatriaCR distributes its stories to. */
export const SOCIAL_NETWORK_VALUES = ["facebook", "instagram"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORK_VALUES)[number];

/**
 * One row per (article, network) distribution attempt.
 *
 * This table is the ledger that makes automated posting safe to run unattended:
 * it is the only thing that guarantees a story is never published twice to the
 * same network, it enforces the minimum gap between posts, and it is what the
 * admin panel reads to show what went out and what failed. A row is written
 * *before* the network call so a crash mid-publish still leaves a trace.
 */
export const socialPosts = mysqlTable(
  "socialPosts",
  {
    id: int("id").autoincrement().primaryKey(),
    articleId: int("articleId").notNull(),
    network: mysqlEnum("network", SOCIAL_NETWORK_VALUES).notNull(),
    status: mysqlEnum("status", ["pending", "posted", "failed", "skipped"])
      .default("pending")
      .notNull(),
    /**
     * "backlog" for the one-time history load of already published stories,
     * "daily" for the ongoing operation, "manual" when an editor pushed the
     * button. Kept so the backlog phase can be capped independently.
     */
    phase: mysqlEnum("phase", ["backlog", "daily", "manual"])
      .default("daily")
      .notNull(),
    /** The 2-3 line caption actually sent to the network. */
    hookText: text("hookText"),
    /** Canonical article URL published as the first comment. */
    linkUrl: text("linkUrl"),
    /** Absolute public JPEG URL handed to Meta (signed at publish time). */
    imageUrl: text("imageUrl"),
    /** Post id returned by Meta, e.g. "1626707244243538_122100..." */
    remotePostId: varchar("remotePostId", { length: 120 }),
    /** Comment id of the first comment carrying the link. */
    remoteCommentId: varchar("remoteCommentId", { length: 120 }),
    /**
     * Whether the link comment succeeded. The post can land while the comment
     * fails (missing pages_manage_engagement), and that combination must be
     * visible in the panel instead of silently counting as a full success.
     */
    commentPosted: boolean("commentPosted").default(false).notNull(),
    /** Human readable Meta error, including code/subcode when present. */
    error: text("error"),
    attempts: int("attempts").default(0).notNull(),
    postedAt: timestamp("postedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    /**
     * One row per story per network, enforced by the database rather than by
     * application logic.
     *
     * Every duplicate the Page has ever received came from trusting the ledger:
     * a lost insert id left rows without a post id, a cleanup deleted one of
     * those rows, and the story became a candidate again — it went out twice with
     * a freshly written caption, so no text comparison could catch it. With this
     * constraint the second insert fails outright, whatever the bug.
     */
    articleNetworkUnique: unique("social_posts_article_network_unique").on(
      table.articleId,
      table.network
    ),
    networkStatusIdx: index("social_posts_network_status_idx").on(
      table.network,
      table.status
    ),
    postedAtIdx: index("social_posts_posted_at_idx").on(table.postedAt),
  })
);

export type SocialPost = typeof socialPosts.$inferSelect;
export type InsertSocialPost = typeof socialPosts.$inferInsert;
