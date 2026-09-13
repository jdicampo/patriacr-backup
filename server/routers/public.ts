import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  CONFIG_DEFAULTS,
  CONFIG_KEYS,
  EXPIRY_DEFAULTS,
  SECTION_KEYS,
  parseExpiryDays,
  sectionExpiryDays,
  type SectionKey,
} from "../../shared/sections";
import { publicProcedure, router } from "../_core/trpc";
import { notifyOwner } from "../_core/notification";
import {
  addContactMessage,
  addSubscriber,
  countArchivedArticles,
  countPublishedArticles,
  countSearchMatchesBySection,
  getArticleBySlug,
  getConfigMap,
  incrementArticleViews,
  listArchivedArticles,
  listPublishedArticles,
  listRelatedArticles,
  listTrendingArticles,
  searchPublishedArticles,
} from "../newsroomDb";
import { getBccrExchangeRate } from "../exchangeRate";
import { fillWithRecentArticles } from "../../shared/homeEditorial";

const sectionSchema = z.enum(SECTION_KEYS);

/**
 * Reads the editable shelf-life windows. Articles older than these windows are
 * hidden from the homepage / sections but never deleted — they live on in the
 * public archive.
 */
const readExpiryWindows = async () => {
  const map = await getConfigMap();
  return {
    home: parseExpiryDays(map[CONFIG_KEYS.homeExpiryDays], EXPIRY_DEFAULTS.home),
    section: parseExpiryDays(
      map[CONFIG_KEYS.sectionExpiryDays],
      EXPIRY_DEFAULTS.section
    ),
  };
};

/** Public-facing article shape — the internal rating is deliberately omitted. */
const toPublicArticle = (row: {
  id: number;
  slug: string;
  title: string;
  description: string;
  body: string;
  imageUrl: string | null;
  imageHeroUrl?: string | null;
  imageCardUrl?: string | null;
  imageMobileUrl?: string | null;
  videoUrl?: string | null;
  relatedSocialUrl?: string | null;
  section: string;
  author: string | null;
  tags: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  imageSource?: string | null;
  imageCredit?: string | null;
  imageLicense?: string | null;
  imageSourceUrl?: string | null;
  views: number;
  publishedAt: Date | null;
  createdAt: Date;
}) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  description: row.description,
  body: row.body,
  imageUrl: row.imageUrl,
  imageHeroUrl: row.imageHeroUrl ?? null,
  imageCardUrl: row.imageCardUrl ?? null,
  imageMobileUrl: row.imageMobileUrl ?? null,
  videoUrl: row.videoUrl ?? null,
  relatedSocialUrl: row.relatedSocialUrl ?? null,
  section: row.section as SectionKey,
  author: row.author,
  tags: row.tags ? row.tags.split(",").filter(Boolean) : [],
  sourceName: row.sourceName ?? null,
  imageSource: row.imageSource ?? null,
  imageCredit: row.imageCredit ?? null,
  imageLicense: row.imageLicense ?? null,
  views: row.views,
  publishedAt: row.publishedAt ?? row.createdAt,
});

/** Only the settings that are safe to expose to anonymous visitors. */
const PUBLIC_CONFIG_KEYS = [
  CONFIG_KEYS.siteTagline,
  CONFIG_KEYS.adsenseClientId,
  CONFIG_KEYS.adsenseSlotTop,
  CONFIG_KEYS.adsenseSlotSidebar,
  CONFIG_KEYS.adsenseSlotInContent,
  CONFIG_KEYS.adsenseSlotHomeMid,
  CONFIG_KEYS.adsenseEnabled,
  // Without this the switch in Settings is inert: the browser would fall back to
  // the shared default and keep showing house creatives even when turned off.
  CONFIG_KEYS.houseAdsEnabled,
  CONFIG_KEYS.whatsappUrl,
  CONFIG_KEYS.facebookUrl,
  CONFIG_KEYS.instagramUrl,
  CONFIG_KEYS.popupEnabled,
  CONFIG_KEYS.popupTitle,
  CONFIG_KEYS.popupSubtitle,
  CONFIG_KEYS.promoEnabled,
  CONFIG_KEYS.promoTitle,
  CONFIG_KEYS.promoDescription,
  CONFIG_KEYS.promoUrl,
  CONFIG_KEYS.promoImageUrl,
  CONFIG_KEYS.promoCta,
  CONFIG_KEYS.contactEmail,
] as const;

export const publicRouter = router({
  /** Site-wide settings needed to render the shell (ads, social, popup, promo). */
  config: publicProcedure.query(async () => {
    const map = await getConfigMap();
    const exposed: Record<string, string> = {};
    for (const key of PUBLIC_CONFIG_KEYS) {
      exposed[key] = map[key] ?? CONFIG_DEFAULTS[key] ?? "";
    }
    return exposed;
  }),

  /** Reference purchase and sale rate for one U.S. dollar, sourced from BCCR. */
  exchangeRate: publicProcedure.query(() => getBccrExchangeRate()),

  /** Everything the homepage needs in one round trip. */
  homepage: publicProcedure.query(async () => {
    const expiry = await readExpiryWindows();
    const [freshTop, freshLatest, trending, recentPublished] = await Promise.all([
      listPublishedArticles({
        limit: 13,
        orderBy: "rating",
        maxAgeDays: expiry.home,
      }),
      listPublishedArticles({
        limit: 12,
        orderBy: "date",
        maxAgeDays: expiry.home,
      }),
      listTrendingArticles(6, expiry.home),
      // This query is deliberately not time-limited. It is used only to fill
      // vacant homepage shelves after current stories have been selected.
      listPublishedArticles({ limit: 48, orderBy: "date" }),
    ]);
    const top = fillWithRecentArticles(freshTop, recentPublished, 13);
    const latest = fillWithRecentArticles(freshLatest, recentPublished, 12);

    const bySection: Partial<Record<SectionKey, ReturnType<typeof toPublicArticle>[]>> =
      {};
    for (const section of SECTION_KEYS) {
      const freshRows = await listPublishedArticles({
        section,
        limit: 4,
        orderBy: "rating",
        maxAgeDays: expiry.home,
      });
      const recentRows = freshRows.length < 4
        ? await listPublishedArticles({ section, limit: 8, orderBy: "date" })
        : [];
      bySection[section] = fillWithRecentArticles(freshRows, recentRows, 4)
        .map(toPublicArticle);
    }

    return {
      lead: top[0] ? toPublicArticle(top[0]) : null,
      secondary: top.slice(1, 5).map(toPublicArticle),
      spotlight: top.slice(5, 13).map(toPublicArticle),
      latest: latest.map(toPublicArticle),
      trending: trending.map(toPublicArticle),
      bySection,
    };
  }),

  /** Paginated listing for a section page. */
  section: publicProcedure
    .input(
      z.object({
        section: sectionSchema,
        page: z.number().int().min(1).max(200).default(1),
        pageSize: z.number().int().min(4).max(40).default(12),
      })
    )
    .query(async ({ input }) => {
      const offset = (input.page - 1) * input.pageSize;
      const expiry = await readExpiryWindows();
      const sectionExpiry = sectionExpiryDays(input.section, expiry.section);
      const rows = await listPublishedArticles({
        section: input.section,
        limit: input.pageSize,
        offset,
        orderBy: "date",
        maxAgeDays: sectionExpiry,
      });
      const total = await countPublishedArticles(input.section, sectionExpiry);
      return {
        items: rows.map(toPublicArticle),
        total,
        page: input.page,
        pageSize: input.pageSize,
        expiryDays: sectionExpiry,
      };
    }),

  /**
   * "Noticias Pasadas": permanent archive of stories that already left the
   * section listings. Ordered newest first so the client can group them by day.
   */
  archive: publicProcedure
    .input(
      z.object({
        section: sectionSchema.optional(),
        page: z.number().int().min(1).max(500).default(1),
        pageSize: z.number().int().min(6).max(60).default(24),
      })
    )
    .query(async ({ input }) => {
      const expiry = await readExpiryWindows();
      const offset = (input.page - 1) * input.pageSize;
      const expiryDaysBySection = Object.fromEntries(
        SECTION_KEYS.map(section => [
          section,
          sectionExpiryDays(section, expiry.section),
        ])
      ) as Partial<Record<SectionKey, number>>;
      const archiveExpiry = input.section
        ? sectionExpiryDays(input.section, expiry.section)
        : expiry.section;
      const rows = await listArchivedArticles({
        olderThanDays: archiveExpiry,
        section: input.section,
        expiryDaysBySection,
        limit: input.pageSize,
        offset,
      });
      const total = await countArchivedArticles(
        archiveExpiry,
        input.section,
        expiryDaysBySection
      );
      return {
        items: rows.map(toPublicArticle),
        total,
        page: input.page,
        pageSize: input.pageSize,
        expiryDays: archiveExpiry,
      };
    }),

  /** Single article by slug, plus related stories. */
  /**
   * Reader-facing search. Looks across headline, standfirst and body of every
   * published story (the archive included, so old coverage stays findable) and
   * can be narrowed to a single section.
   */
  search: publicProcedure
    .input(
      z.object({
        query: z.string().max(160).default(""),
        section: sectionSchema.optional(),
        page: z.number().int().min(1).max(200).default(1),
        pageSize: z.number().int().min(6).max(40).default(12),
      })
    )
    .query(async ({ input }) => {
      const term = input.query.trim();
      if (term.length < 2) {
        return {
          items: [],
          total: 0,
          page: 1,
          pageSize: input.pageSize,
          countsBySection: {} as Record<string, number>,
          query: term,
          why: "too-short" as const,
        };
      }

      const offset = (input.page - 1) * input.pageSize;
      const { items, total } = await searchPublishedArticles({
        query: term,
        section: input.section,
        limit: input.pageSize,
        offset,
      });
      const countsBySection = await countSearchMatchesBySection(term);

      return {
        items: items.map(toPublicArticle),
        total,
        page: input.page,
        pageSize: input.pageSize,
        countsBySection,
        query: term,
        why: "ok" as const,
      };
    }),

  article: publicProcedure
    .input(z.object({ slug: z.string().min(1).max(220) }))
    .query(async ({ input }) => {
      const row = await getArticleBySlug(input.slug);
      if (!row || row.status !== "published") {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "La nota solicitada no esta disponible.",
        });
      }
      void incrementArticleViews(row.id).catch(() => undefined);
      const related = await listRelatedArticles(
        row.section as SectionKey,
        row.id,
        4
      );
      return {
        article: toPublicArticle(row),
        related: related.map(toPublicArticle),
      };
    }),

  /** Newsletter signup from the popup or the footer form. */
  subscribe: publicProcedure
    .input(
      z.object({
        email: z.string().email().max(320),
        name: z.string().max(160).optional(),
        source: z.string().max(60).default("popup"),
      })
    )
    .mutation(async ({ input }) => {
      await addSubscriber({
        email: input.email.trim().toLowerCase(),
        name: input.name?.trim() || null,
        source: input.source,
        status: "active",
      });
      return { success: true } as const;
    }),

  /** Contact form submission stored in the DB and pushed to the owner inbox. */
  contact: publicProcedure
    .input(
      z.object({
        name: z.string().min(2).max(160),
        email: z.string().email().max(320),
        subject: z.string().min(3).max(240),
        message: z.string().min(10).max(5000),
      })
    )
    .mutation(async ({ input }) => {
      const config = await getConfigMap();
      const destination =
        config[CONFIG_KEYS.contactEmail] ||
        CONFIG_DEFAULTS[CONFIG_KEYS.contactEmail];

      await addContactMessage({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        subject: input.subject.trim(),
        message: input.message.trim(),
        deliveredTo: destination,
        delivered: false,
      });

      const notified = await notifyOwner({
        title: `PatriaCR | Nuevo mensaje de contacto: ${input.subject.trim()}`,
        content: [
          `Destinatario configurado: ${destination}`,
          `Nombre: ${input.name.trim()}`,
          `Correo: ${input.email.trim()}`,
          `Asunto: ${input.subject.trim()}`,
          "",
          input.message.trim(),
        ].join("\n"),
      }).catch(() => false);

      return { success: true, notified } as const;
    }),
});
