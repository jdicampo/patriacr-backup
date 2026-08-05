/**
 * Admin surface for social distribution.
 *
 * Kept in its own router because the panel needs a different shape than the
 * newsroom one: counters and a ledger rather than an article queue, plus the
 * on/off switches that gate the cron. Every procedure is admin-only — a wrong
 * click here publishes to the real Page.
 */
import { z } from "zod";
import {
  CONFIG_KEYS,
  SOCIAL_MAX_PER_DAY_MAX,
  SOCIAL_MAX_PER_DAY_MIN,
  SOCIAL_MIN_GAP_MAX,
  SOCIAL_MIN_GAP_MIN,
  SOCIAL_BACKLOG_MAX,
  RATING_MAX,
  RATING_MIN,
} from "../../shared/sections";
import { adminProcedure, router } from "../_core/trpc";
import { getConfigMap, setConfigValues } from "../newsroomDb";
import {
  getSocialStats,
  listManualCandidates,
  listSocialPosts,
} from "../socialDb";
import {
  publishArticleManually,
  readSocialSettings,
  runSocialTick,
} from "../socialQueue";
import { fetchTokenExpiry, probeMetaCredentials } from "../socialMeta";
import { describeTokenExpiry } from "../../shared/tokenExpiry";

const networkSchema = z.enum(["facebook", "instagram"]);

/**
 * Settings the panel is allowed to change. Numbers travel as strings because
 * `siteConfig` is a key/value table; the clamping lives in `readSocialSettings`
 * so an out-of-range value can never reach the scheduler.
 */
const settingsSchema = z.object({
  socialEnabled: z.enum(["true", "false"]).optional(),
  socialToFacebook: z.enum(["true", "false"]).optional(),
  socialToInstagram: z.enum(["true", "false"]).optional(),
  socialLinkInComment: z.enum(["true", "false"]).optional(),
  socialMaxPerDay: z
    .number()
    .int()
    .min(SOCIAL_MAX_PER_DAY_MIN)
    .max(SOCIAL_MAX_PER_DAY_MAX)
    .optional(),
  socialMinGapMinutes: z
    .number()
    .int()
    .min(SOCIAL_MIN_GAP_MIN)
    .max(SOCIAL_MIN_GAP_MAX)
    .optional(),
  socialBacklogTarget: z
    .number()
    .int()
    .min(0)
    .max(SOCIAL_BACKLOG_MAX)
    .optional(),
  socialMinRating: z.number().int().min(RATING_MIN).max(RATING_MAX).optional(),
  socialSiteUrl: z.string().max(300).optional(),
});

export const socialRouter = router({
  /** Everything the panel needs on first paint: settings, counters, ledger. */
  overview: adminProcedure
    .input(
      z
        .object({
          network: networkSchema.optional(),
          limit: z.number().int().min(5).max(100).default(30),
        })
        .default({ limit: 30 })
    )
    .query(async ({ input }) => {
      const config = await getConfigMap();
      const [facebook, instagram, posts] = await Promise.all([
        getSocialStats("facebook"),
        getSocialStats("instagram"),
        listSocialPosts({ limit: input.limit, network: input.network }),
      ]);
      return {
        settings: readSocialSettings(config),
        stats: { facebook, instagram },
        posts,
      };
    }),

  /**
   * Live check against the Graph API. Separated from `overview` so a Meta
   * outage or an expired token slows down one card instead of the whole page.
   */
  credentials: adminProcedure.query(async () => {
    const [probe, expiry] = await Promise.all([
      probeMetaCredentials(),
      fetchTokenExpiry(),
    ]);
    const tokenStatus = describeTokenExpiry({
      expiresAt:
        expiry && expiry.neverExpires === false
          ? expiry.expiresAt.getTime()
          : null,
      neverExpires: expiry?.neverExpires === true,
    });
    return { ...probe, tokenStatus };
  }),

  updateSettings: adminProcedure
    .input(settingsSchema)
    .mutation(async ({ input }) => {
      const values: Record<string, string> = {};
      const assign = (key: string, value: string | number | undefined) => {
        if (value !== undefined) values[key] = String(value);
      };
      assign(CONFIG_KEYS.socialEnabled, input.socialEnabled);
      assign(CONFIG_KEYS.socialToFacebook, input.socialToFacebook);
      assign(CONFIG_KEYS.socialToInstagram, input.socialToInstagram);
      assign(CONFIG_KEYS.socialLinkInComment, input.socialLinkInComment);
      assign(CONFIG_KEYS.socialMaxPerDay, input.socialMaxPerDay);
      assign(CONFIG_KEYS.socialMinGapMinutes, input.socialMinGapMinutes);
      assign(CONFIG_KEYS.socialBacklogTarget, input.socialBacklogTarget);
      assign(CONFIG_KEYS.socialMinRating, input.socialMinRating);
      if (input.socialSiteUrl !== undefined) {
        assign(CONFIG_KEYS.socialSiteUrl, input.socialSiteUrl.trim());
      }
      if (Object.keys(values).length > 0) await setConfigValues(values);
      const config = await getConfigMap();
      return { settings: readSocialSettings(config) };
    }),

  /**
   * Runs one scheduler tick by hand. Respects the gap and the daily cap exactly
   * like the cron does, so the button is a safe way to see what would happen.
   */
  runNow: adminProcedure
    .input(
      z
        .object({ networks: z.array(networkSchema).optional() })
        .default({})
    )
    .mutation(async ({ input }) => {
      const { results, settings } = await runSocialTick({
        networks:
          input.networks && input.networks.length > 0
            ? input.networks
            : undefined,
      });
      return { results, settings };
    }),

  /** Pushes one specific story now, bypassing the gap and the cap on purpose. */
  publishArticle: adminProcedure
    .input(
      z.object({
        articleId: z.number().int().positive(),
        network: networkSchema,
      })
    )
    .mutation(({ input }) =>
      publishArticleManually({
        articleId: input.articleId,
        network: input.network,
      })
    ),

  /**
   * Stories the editor can push right now, so the panel can show the numbers
   * instead of asking anyone to remember them.
   */
  manualCandidates: adminProcedure
    .input(
      z
        .object({
          network: networkSchema.default("facebook"),
          limit: z.number().int().min(1).max(50).default(20),
          search: z.string().trim().max(120).optional(),
        })
        .default({ network: "facebook", limit: 20 })
    )
    .query(async ({ input }) => {
      const candidates = await listManualCandidates({
        network: input.network,
        limit: input.limit,
        search: input.search,
      });
      return candidates.map(article => ({
        id: article.id,
        numero: article.numeroNota,
        title: article.title,
        section: article.section,
        rating: article.rating,
        publishedAt: article.publishedAt,
      }));
    }),
});
