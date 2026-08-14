import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  CONFIG_DEFAULTS,
  CONFIG_KEYS,
  EXPIRY_DEFAULTS,
  SECTION_KEYS,
  parseExpiryDays,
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
  imageMobileUrl?: string | null;
  imageCardUrl?: string | null;
  videoUrl?: string | null;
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
  imageMobileUrl: row.imageMobileUrl ?? null,
  imageCardUrl: row.imageCardUrl ?? null,
  videoUrl: row.videoUrl ?? null,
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

/** Homepage/listing payload: cards do not need the full markdown body. */
const toPublicPreview = (row: Parameters<typeof toPublicArticle>[0]) => {
  const article = toPublicArticle(row);
  const wordCount = row.body.trim().split(/\s+/).filter(Boolean).length;
  const { body: _body, ...preview } = article;
  return {
    ...preview,
    body: "",
    readingMinutes: Math.max(1, Math.ceil(wordCount / 220)),
  };
};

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

  /** Everything the homepage needs in one round trip. */
  homepage: publicProcedure.query(async () => {
    const expiry = await readExpiryWindows();
    const [top, latest, trending, sectionEntries] = await Promise.all([
      listPublishedArticles({ limit: 13, orderBy: "rating", maxAgeDays: expiry.home }),
      listPublishedArticles({ limit: 12, orderBy: "date", maxAgeDays: expiry.home }),
      listTrendingArticles(6, expiry.home),
      Promise.all(
        SECTION_KEYS.map(async section => [
          section,
          await listPublishedArticles({
            section,
            limit: 4,
            orderBy: "rating",
            maxAgeDays: expiry.home,
          }),
        ] as const)
      ),
    ]);

    const bySection = Object.fromEntries(
      sectionEntries.map(([section, rows]) => [section, rows.map(toPublicPreview)])
    ) as Partial<Record<SectionKey, ReturnType<typeof toPublicPreview>[]>>;

    return {
      lead: top[0] ? toPublicPreview(top[0]) : null,
      secondary: top.slice(1, 5).map(toPublicPreview),
      spotlight: top.slice(5, 13).map(toPublicPreview),
      latest: latest.map(toPublicPreview),
      trending: trending.map(toPublicPreview),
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
      const rows = await listPublishedArticles({
        section: input.section,
        limit: input.pageSize,
        offset,
        orderBy: "date",
        maxAgeDays: expiry.section,
      });
      const total = await countPublishedArticles(input.section, expiry.section);
      return {
        items: rows.map(toPublicArticle),
        total,
        page: input.page,
        pageSize: input.pageSize,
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
      const rows = await listArchivedArticles({
        olderThanDays: expiry.section,
        section: input.section,
        limit: input.pageSize,
        offset,
      });
      const total = await countArchivedArticles(expiry.section, input.section);
      return {
        items: rows.map(toPublicArticle),
        total,
        page: input.page,
        pageSize: input.pageSize,
        expiryDays: expiry.section,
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

  exchangeRate: publicProcedure.query(async () => {
    // Simple in-memory cache for exchange rate (1 hour) to protect BCCR / gometa endpoint
    const globalCache = globalThis as unknown as {
      _cachedExchange?: { data: { compra: number; venta: number; date: string }; expiresAt: number };
    };
    const now = Date.now();
    if (globalCache._cachedExchange && globalCache._cachedExchange.expiresAt > now) {
      return globalCache._cachedExchange.data;
    }

    try {
      const res = await fetch("https://apis.gometa.org/tdc/tdc.json", {
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const json = (await res.json()) as { compra?: number; venta?: number; compra_date?: string };
        const compra = Number(json.compra);
        const venta = Number(json.venta);
        if (Number.isFinite(compra) && Number.isFinite(venta)) {
          const data = {
            compra,
            venta,
            date: json.compra_date || new Date().toISOString().slice(0, 10),
          };
          globalCache._cachedExchange = { data, expiresAt: now + 3600_000 };
          return data;
        }
      }
    } catch {
      // Fallback below if fetch fails
    }

    const fallback = { compra: 446.85, venta: 452.18, date: new Date().toISOString().slice(0, 10) };
    return fallback;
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
