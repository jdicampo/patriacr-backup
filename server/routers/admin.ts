import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  ARTICLE_STATUSES,
  CONFIG_KEYS,
  normalizeSourceName,
  RATING_MAX,
  RATING_MIN,
  SECTION_KEYS,
} from "../../shared/sections";
import { adminProcedure, router } from "../_core/trpc";
import {
  generateCoverWithOpenAi,
  generateSocialPostWithOpenAi,
  imagePromptFromArticle,
  improveArticleWithOpenAi,
} from "../openaiEditorial";
import { callMCPTool } from "../MCPConnexions";
import type { MCPProvider } from "../../shared/mcpModels";
import {
  buildImageKey,
  IMAGE_ERROR_MESSAGES,
  validateImagePayload,
} from "../imageUpload";
import {
  buildVideoKey,
  normalizeVideoUrl,
  validateVideoPayload,
  VIDEO_ERROR_MESSAGES,
} from "../videoUpload";
import { storagePut } from "../storage";
import { createArticleImageVariantsFromUrl } from "../imageVariants";
import {
  buildUniqueSlug,
  deleteArticle,
  deleteContactMessage,
  finishAutomationRun,
  getAdminStats,
  getArticleById,
  getConfigMap,
  insertArticle,
  isEditorialAssigneeEmail,
  listArticlesForAdmin,
  listAutomationRuns,
  listContactMessages,
  listEditorialAssignees,
  listSubscribers,
  markContactMessageRead,
  removeSubscriber,
  setConfigValues,
  startAutomationRun,
  updateArticle,
} from "../newsroomDb";
import {
  addEditorialAccess,
  listEditorialTeam,
  removeEditorialAccess,
} from "../db";
import { runNewsroom, sanitizeBody, SLOT_LABELS } from "../newsroom";
import { normalizeSocialEmbedUrl } from "../../shared/socialEmbed";
import { normalizeEmail } from "../../shared/editorAccess";

const sectionSchema = z.enum(SECTION_KEYS);

function parseMcpJson(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  const text = String(value ?? "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();

  const parseObject = (candidate: string): Record<string, unknown> | null => {
    try {
      const parsed: unknown = JSON.parse(candidate);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  };

  const direct = parseObject(text);
  if (direct) return direct;

  // Try every plausible object boundary. This handles provider reasoning,
  // Markdown fences, introductory text, and braces that appear before JSON.
  for (let start = text.indexOf("{"); start >= 0; start = text.indexOf("{", start + 1)) {
    for (let end = text.lastIndexOf("}"); end > start; end = text.lastIndexOf("}", end - 1)) {
      const parsed = parseObject(text.slice(start, end + 1));
      if (parsed) return parsed;
    }
  }
  throw new Error("La respuesta no contiene un objeto JSON válido.");
}

/**
 * A published note must carry a cover image.
 *
 * The editor supplies the photograph for every note, so the newsroom no longer
 * illustrates anything; without this gate an approval click would put an
 * uncovered note on the front page, which is the failure the whole change is
 * meant to prevent. Enforced on the server because the queue button is not the
 * gate: `updateArticle`, `setStatus` and the bulk approval all pass through it.
 */
function requireCoverToPublish(
  status: string | undefined,
  imageUrl: string | null | undefined
): void {
  if (status !== "published") return;
  if ((imageUrl ?? "").trim() !== "") return;
  throw new TRPCError({
    code: "BAD_REQUEST",
    message:
      "La nota no tiene imagen. Suba la imagen relacionada antes de publicarla.",
  });
}

type ArticleImageCandidate = {
  id: number;
  numeroNota?: number | null;
  imageUrl?: string | null;
  imageCardUrl?: string | null;
  imageHeroUrl?: string | null;
  imageMobileUrl?: string | null;
};

function hasAllImageVariants(article: ArticleImageCandidate): boolean {
  return [
    article.imageCardUrl,
    article.imageHeroUrl,
    article.imageMobileUrl,
  ].every(url => Boolean(url?.trim()));
}

async function requiredImageVariantsForPublication(
  article: ArticleImageCandidate
): Promise<Partial<ArticleImageCandidate>> {
  requireCoverToPublish("published", article.imageUrl);
  if (hasAllImageVariants(article)) return {};
  try {
    return await createArticleImageVariantsFromUrl(
      article.imageUrl!.trim(),
      article.numeroNota ?? article.id
    );
  } catch (error) {
    console.warn(
      "[Image variants] No se pudo preparar portada publicable",
      article.id,
      error
    );
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "No se pudieron optimizar las variantes WebP de la imagen. Intente guardar la portada nuevamente antes de publicar.",
    });
  }
}

const statusSchema = z.enum(ARTICLE_STATUSES);
const ratingSchema = z.number().int().min(RATING_MIN).max(RATING_MAX);

/** Validates an assignment without ever changing a person's dashboard access. */
async function resolveEditorialAssignee(
  email: string | null | undefined
): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  if (!(await isEditorialAssigneeEmail(normalized))) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Ese correo no corresponde a un editor autorizado del dashboard. La asignación no otorga permisos de acceso.",
    });
  }
  return normalized;
}

const editableConfigSchema = z.object({
  contactEmail: z.string().email().max(320).optional(),
  siteTagline: z.string().max(300).optional(),
  adsenseClientId: z.string().max(120).optional(),
  adsenseSlotTop: z.string().max(60).optional(),
  adsenseSlotSidebar: z.string().max(60).optional(),
  adsenseSlotInContent: z.string().max(60).optional(),
  adsenseSlotHomeMid: z.string().max(60).optional(),
  adsenseEnabled: z.enum(["true", "false"]).optional(),
  // Missing here until now, so the switch in Ajustes was drawn but its value was
  // dropped on save: an unlisted key never reaches setConfigValues.
  houseAdsEnabled: z.enum(["true", "false"]).optional(),
  whatsappUrl: z.string().max(400).optional(),
  facebookUrl: z.string().max(400).optional(),
  instagramUrl: z.string().max(400).optional(),
  popupEnabled: z.enum(["true", "false"]).optional(),
  popupTitle: z.string().max(200).optional(),
  popupSubtitle: z.string().max(400).optional(),
  promoEnabled: z.enum(["true", "false"]).optional(),
  promoTitle: z.string().max(160).optional(),
  promoDescription: z.string().max(600).optional(),
  promoUrl: z.string().max(400).optional(),
  promoImageUrl: z.string().max(600).optional(),
  promoCta: z.string().max(80).optional(),
  automationEnabled: z.enum(["true", "false"]).optional(),
  automationPerSection: z.string().max(2).optional(),
  autoPublish: z.enum(["true", "false"]).optional(),
  /**
   * Whether the newsroom illustrates a note on its own. Off means the editor
   * attaches the photograph, and an uncovered note cannot be published.
   */
  imageGenerationEnabled: z.enum(["true", "false"]).optional(),
  /**
   * Comma separated domains whose stories always wait for an editor, whatever
   * autoPublish says and whatever the verifier concluded.
   */
  reviewSources: z.string().max(600).optional(),
  newsFreshnessHours: z.string().max(3).optional(),
  homeExpiryDays: z.string().max(3).optional(),
  sectionExpiryDays: z.string().max(3).optional(),
});

export const adminRouter = router({
  stats: adminProcedure.query(() => getAdminStats()),

  /** Owner-managed editorial accounts. Adding one never sends credentials. */
  teamMembers: adminProcedure.query(() => listEditorialTeam()),

  addTeamMember: adminProcedure
    .input(z.object({ email: z.string().email().max(320) }))
    .mutation(async ({ input }) => {
      const email = await addEditorialAccess(input.email);
      return { success: true, email } as const;
    }),

  removeTeamMember: adminProcedure
    .input(z.object({ email: z.string().email().max(320) }))
    .mutation(async ({ input }) => {
      await removeEditorialAccess(input.email);
      return { success: true } as const;
    }),

  /** Existing editorial users who can be made responsible for a note. */
  editorialAssignees: adminProcedure.query(() => listEditorialAssignees()),

  /** Filterable article queue for the review dashboard. */
  articles: adminProcedure
    .input(
      z.object({
        status: statusSchema.optional(),
        section: sectionSchema.optional(),
        origin: z.enum(["auto", "manual"]).optional(),
        assignee: z.string().email().max(320).optional(),
        unassigned: z.boolean().optional(),
        search: z.string().max(200).optional(),
        /** ISO calendar day (YYYY-MM-DD) marking the start of the range. */
        from: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        /** ISO calendar day (YYYY-MM-DD) marking the end of the range. */
        to: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        page: z.number().int().min(1).max(500).default(1),
        pageSize: z.number().int().min(5).max(60).default(20),
      })
    )
    .query(async ({ input }) => {
      // The client sends calendar days; widen them to cover the whole day so a
      // single-day filter does not silently exclude everything after midnight.
      const from = input.from ? new Date(`${input.from}T00:00:00`) : undefined;
      const to = input.to ? new Date(`${input.to}T23:59:59.999`) : undefined;
      const { items, total } = await listArticlesForAdmin({
        status: input.status,
        section: input.section,
        origin: input.origin,
        assignee: input.assignee,
        unassigned: input.unassigned,
        search: input.search,
        from,
        to,
        limit: input.pageSize,
        offset: (input.page - 1) * input.pageSize,
      });
      return { items, total, page: input.page, pageSize: input.pageSize };
    }),

  article: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const row = await getArticleById(input.id);
      if (!row) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nota no encontrada",
        });
      }
      return row;
    }),

  /** Creates an editor-authored article. */
  createArticle: adminProcedure
    .input(
      z.object({
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(40),
        section: sectionSchema,
        rating: ratingSchema.default(3),
        // A newly authored or AI-polished note always starts in review. Publishing
        // remains a separate, explicit editor action once text, cover and post have
        // been checked.
        status: statusSchema.default("pending"),
        imageUrl: z.string().max(1000).optional(),
        videoUrl: z.string().max(1000).optional(),
        relatedSocialUrl: z.string().max(1000).optional(),
        assignedToEmail: z.string().email().max(320).nullable().optional(),
        author: z.string().max(120).optional(),
        tags: z.string().max(290).optional(),
        socialCopy: z.string().max(5000).optional(),
        sourceName: z.string().max(160).optional(),
      })
    )
    .mutation(async ({ input }) => {
      if (input.status === "published") {
        requireCoverToPublish("published", input.imageUrl?.trim() || null);
      }
      const slug = await buildUniqueSlug(input.title);
      const sourceName = normalizeSourceName(input.sourceName) || null;
      const assignedToEmail = await resolveEditorialAssignee(
        input.assignedToEmail
      );
      // A YouTube link is reduced to its canonical watch URL, and anything a
      // browser could not play is refused here — better a clear message to the
      // editor than a dead player discovered by a reader.
      const video = normalizeVideoUrl(input.videoUrl);
      if (!video.ok) {
        throw new TRPCError({ code: "BAD_REQUEST", message: video.message });
      }
      const relatedSocial = normalizeSocialEmbedUrl(input.relatedSocialUrl);
      if (!relatedSocial.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: relatedSocial.message,
        });
      }
      const requestedStatus = input.status;
      const id = await insertArticle({
        slug,
        title: input.title.trim(),
        description: sanitizeBody(input.description).slice(0, 800),
        body: sanitizeBody(input.body),
        section: input.section,
        // No source preset here: a note the editor typed carries the rating the
        // editor chose. The preset only seeds what the writer proposes.
        rating: input.rating,
        // A new item waits for its derivatives before it can become public.
        status: requestedStatus === "published" ? "pending" : requestedStatus,
        origin: "manual",
        imageUrl: input.imageUrl?.trim() || null,
        videoUrl: video.url || null,
        relatedSocialUrl: relatedSocial.url,
        assignedToEmail,
        assignedAt: assignedToEmail ? new Date() : null,
        author: input.author?.trim() || "Redaccion PatriaCR",
        tags: input.tags?.trim() || null,
        socialCopy: input.socialCopy?.trim() || null,
        sourceName,
        publishedAt: null,
      });
      const imageUrl = input.imageUrl?.trim() || null;
      let imageVariants: Partial<ArticleImageCandidate> = {};
      if (imageUrl) {
        try {
          imageVariants = await createArticleImageVariantsFromUrl(imageUrl, id);
          await updateArticle(id, imageVariants as never);
        } catch (error) {
          console.warn(
            "[Image variants] No se pudo crear variante inicial",
            id,
            error
          );
          if (requestedStatus === "published") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "La nota quedó pendiente porque no se pudieron optimizar sus imágenes. Revise la portada e intente guardarla de nuevo.",
            });
          }
        }
      }
      if (requestedStatus === "published") {
        const variants = await requiredImageVariantsForPublication({
          id,
          imageUrl,
          ...imageVariants,
        });
        await updateArticle(id, {
          ...variants,
          status: "published",
          publishedAt: new Date(),
        } as never);
      }
      return { id, slug };
    }),

  /** Updates any editable field; regenerates the slug when the title changes. */
  updateArticle: adminProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        title: z.string().min(6).max(290).optional(),
        description: z.string().min(10).max(800).optional(),
        body: z.string().min(40).optional(),
        section: sectionSchema.optional(),
        rating: ratingSchema.optional(),
        status: statusSchema.optional(),
        imageUrl: z.string().max(1000).optional(),
        videoUrl: z.string().max(1000).optional(),
        relatedSocialUrl: z.string().max(1000).optional(),
        assignedToEmail: z.string().email().max(320).nullable().optional(),
        author: z.string().max(120).optional(),
        tags: z.string().max(290).optional(),
        socialCopy: z.string().max(5000).optional(),
        sourceName: z.string().max(160).optional(),
        featured: z.boolean().optional(),
        regenerateSlug: z.boolean().default(false),
      })
    )
    .mutation(async ({ input }) => {
      const existing = await getArticleById(input.id);
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nota no encontrada",
        });
      }

      const values: Record<string, unknown> = {};
      if (input.title !== undefined) values.title = input.title.trim();
      if (input.description !== undefined)
        values.description = sanitizeBody(input.description).slice(0, 800);
      if (input.body !== undefined) values.body = sanitizeBody(input.body);
      if (input.section !== undefined) values.section = input.section;
      if (input.imageUrl !== undefined)
        values.imageUrl = input.imageUrl.trim() || null;
      const imageForSave =
        input.imageUrl !== undefined
          ? (values.imageUrl as string | null)
          : existing.imageUrl;
      if (
        imageForSave &&
        (imageForSave !== existing.imageUrl || !hasAllImageVariants(existing))
      ) {
        try {
          Object.assign(
            values,
            await createArticleImageVariantsFromUrl(
              imageForSave,
              existing.numeroNota ?? existing.id
            )
          );
        } catch (error) {
          console.warn(
            "[Image variants] No se pudo crear variante de nota",
            existing.id,
            error
          );
          if (input.status === "published") {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "No se pudieron optimizar las variantes WebP de la imagen. Revise la portada antes de publicar.",
            });
          }
        }
      }
      if (input.videoUrl !== undefined) {
        const video = normalizeVideoUrl(input.videoUrl);
        if (!video.ok) {
          throw new TRPCError({ code: "BAD_REQUEST", message: video.message });
        }
        values.videoUrl = video.url || null;
      }
      if (input.relatedSocialUrl !== undefined) {
        const relatedSocial = normalizeSocialEmbedUrl(input.relatedSocialUrl);
        if (!relatedSocial.ok) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: relatedSocial.message,
          });
        }
        values.relatedSocialUrl = relatedSocial.url;
      }
      if (input.assignedToEmail !== undefined) {
        const assignedToEmail = await resolveEditorialAssignee(
          input.assignedToEmail
        );
        values.assignedToEmail = assignedToEmail;
        values.assignedAt = assignedToEmail ? new Date() : null;
      }
      if (input.author !== undefined)
        values.author = input.author.trim() || "Redaccion PatriaCR";
      if (input.tags !== undefined) values.tags = input.tags.trim() || null;
      if (input.socialCopy !== undefined)
        values.socialCopy = input.socialCopy.trim() || null;
      if (input.sourceName !== undefined)
        values.sourceName = normalizeSourceName(input.sourceName) || null;
      if (input.featured !== undefined) values.featured = input.featured;

      if (input.rating !== undefined) {
        // Stored as typed. Re-capping on save was what made the stars snap back to
        // 2 on digital506 stories with no explanation.
        values.rating = input.rating;
      }

      if (input.status !== undefined) {
        values.status = input.status;
        // Against the cover the row will END UP with, so clearing the image and
        // publishing in the same save is caught too.
        requireCoverToPublish(input.status, imageForSave);
        if (input.status === "published") {
          Object.assign(
            values,
            await requiredImageVariantsForPublication({
              id: existing.id,
              numeroNota: existing.numeroNota,
              imageUrl: imageForSave,
              imageCardUrl:
                (values.imageCardUrl as string | null | undefined) ??
                existing.imageCardUrl,
              imageHeroUrl:
                (values.imageHeroUrl as string | null | undefined) ??
                existing.imageHeroUrl,
              imageMobileUrl:
                (values.imageMobileUrl as string | null | undefined) ??
                existing.imageMobileUrl,
            })
          );
        }
        if (input.status === "published" && !existing.publishedAt) {
          values.publishedAt = new Date();
        }
      }

      const titleChanged =
        input.title !== undefined && input.title.trim() !== existing.title;
      if (input.regenerateSlug || titleChanged) {
        values.slug = await buildUniqueSlug(
          input.title?.trim() ?? existing.title,
          existing.id
        );
      }

      await updateArticle(input.id, values as never);
      return { success: true, slug: (values.slug as string) ?? existing.slug };
    }),

  /** Approve / reject shortcut used by the review queue. */
  setStatus: adminProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        status: statusSchema,
        rating: ratingSchema.optional(),
      })
    )
    .mutation(async ({ input }) => {
      const existing = await getArticleById(input.id);
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nota no encontrada",
        });
      }
      const values: Record<string, unknown> = { status: input.status };
      requireCoverToPublish(input.status, existing.imageUrl);
      if (input.status === "published") {
        Object.assign(
          values,
          await requiredImageVariantsForPublication({
            id: existing.id,
            numeroNota: existing.numeroNota,
            imageUrl: existing.imageUrl,
            imageCardUrl: existing.imageCardUrl,
            imageHeroUrl: existing.imageHeroUrl,
            imageMobileUrl: existing.imageMobileUrl,
          })
        );
      }
      if (input.rating !== undefined) {
        values.rating = input.rating;
      }
      if (input.status === "published" && !existing.publishedAt) {
        values.publishedAt = new Date();
      }
      if (input.status === "published" || input.status === "rejected") {
        values.assignedToEmail = null;
        values.assignedAt = null;
      }
      await updateArticle(input.id, values as never);
      return { success: true } as const;
    }),

  setRating: adminProcedure
    .input(z.object({ id: z.number().int().positive(), rating: ratingSchema }))
    .mutation(async ({ input }) => {
      const existing = await getArticleById(input.id);
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nota no encontrada",
        });
      }
      await updateArticle(input.id, {
        rating: input.rating,
      });
      return { success: true } as const;
    }),

  /** Assigns or clears the editor responsible for working a specific story. */
  setAssignee: adminProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        assignedToEmail: z.string().email().max(320).nullable(),
      })
    )
    .mutation(async ({ input }) => {
      const existing = await getArticleById(input.id);
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nota no encontrada",
        });
      }
      const assignedToEmail = await resolveEditorialAssignee(
        input.assignedToEmail
      );
      await updateArticle(input.id, {
        assignedToEmail,
        assignedAt: assignedToEmail ? new Date() : null,
      });
      return { success: true, assignedToEmail } as const;
    }),

  deleteArticle: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await deleteArticle(input.id);
      return { success: true } as const;
    }),

  /**
   * Runs only when an editor requests it. The response is a draft proposal: it
   * does not overwrite the note until the editor reviews it and presses Guardar.
   */
  improveArticleWriting: adminProcedure
    .input(
      z.object({
        articleId: z.number().int().positive().optional(),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(120).max(30_000),
      })
    )
    .mutation(async ({ input }) => {
      const existing = input.articleId
        ? await getArticleById(input.articleId)
        : undefined;
      return improveArticleWithOpenAi({
        title: input.title,
        description: input.description,
        body: input.body,
        sourceUrl: existing?.sourceUrl,
      });
    }),

  generateSocialPost: adminProcedure
    .input(
      z.object({
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(120).max(30_000),
      })
    )
    .mutation(async ({ input }) => {
      const socialPost = await generateSocialPostWithOpenAi(input);
      return { socialPost };
    }),

  /**
   * Creates one contextual cover only when the editor requests it. The prompt
   * intentionally uses the title and description, not the whole article body,
   * and the URL is returned to the form but not persisted until Save.
   */
  generateArticleImage: adminProcedure
    .input(
      z.object({
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
      })
    )
    .mutation(async ({ input }) => {
      const { url } = await generateCoverWithOpenAi({ ...input, body: "" });
      if (!url) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "No se pudo generar la imagen",
        });
      }
      return { url };
    }),

  mcpImproveArticle: adminProcedure
    .input(
      z.object({
        articleId: z.number().int().positive().optional(),
        provider: z.enum(["openai", "anthropic", "deepseek"]),
        model: z.string().min(1).max(120),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(120).max(30_000),
      })
    )
    .mutation(async ({ input }) => {
      const existing = input.articleId
        ? await getArticleById(input.articleId)
        : undefined;
      const response = await callMCPTool("improve_note", {
        articleId: input.articleId,
        provider: input.provider as MCPProvider,
        model: input.model,
        note: {
          title: input.title,
          description: input.description,
          body: input.body,
          source: existing?.sourceUrl,
        },
      });
      try {
        return parseMcpJson(response.result) as {
          title: string;
          description: string;
          body: string;
          verificationStatus?: string;
          verificationNote?: string;
        };
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "El proveedor MCP devolvió una respuesta que no se pudo leer.",
        });
      }
    }),

  mcpGenerateSocialPost: adminProcedure
    .input(
      z.object({
        articleId: z.number().int().positive().optional(),
        provider: z.enum(["openai", "anthropic", "deepseek"]),
        model: z.string().min(1).max(120),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(120).max(30_000),
      })
    )
    .mutation(async ({ input }) => {
      const response = await callMCPTool("create_social_post", {
        articleId: input.articleId,
        provider: input.provider as MCPProvider,
        model: input.model,
        note: {
          title: input.title,
          description: input.description,
          body: input.body,
        },
      });
      return { socialPost: String(response.socialPost ?? "") };
    }),

  mcpGenerateArticleImage: adminProcedure
    .input(
      z.object({
        articleId: z.number().int().positive().optional(),
        provider: z.enum(["openai", "anthropic", "deepseek"]),
        model: z.string().min(1).max(120),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        prompt: z.string().max(2_000).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const response = await callMCPTool("generate_image", {
        articleId: input.articleId,
        provider: input.provider as MCPProvider,
        model: input.model,
        prompt: [
          imagePromptFromArticle({
            title: input.title,
            description: input.description,
            body: "",
          }),
          input.prompt?.trim()
            ? `INSTRUCCIONES ADICIONALES DEL EDITOR:\n${input.prompt.trim()}`
            : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        size: "1536x1024",
      });
      const item = Array.isArray(response.image) ? response.image[0] : undefined;
      const base64 =
        item && typeof item === "object" && "b64_json" in item
          ? String((item as { b64_json?: unknown }).b64_json ?? "")
          : "";
      const image = validateImagePayload(base64, "image/jpeg");
      if (!image.ok) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "El proveedor MCP no devolvió una imagen JPEG utilizable.",
        });
      }
      const { url } = await storagePut(
        buildImageKey(image.type, input.articleId),
        image.bytes,
        image.type
      );
      return { url };
    }),

  /**
   * Stores a cover image the editor picked from their own device.
   *
   * Base64 over tRPC rather than a separate multipart endpoint: the payload is
   * capped at a few megabytes, and this keeps the call type-safe and authorised
   * like every other admin procedure. When an articleId is supplied the cover is
   * saved right away, matching how the AI generation path already behaves.
   */
  uploadArticleImage: adminProcedure
    .input(
      z.object({
        /** Base64, with or without the `data:` prefix a FileReader produces. */
        data: z.string().min(1).max(12_000_000),
        contentType: z.string().max(100).default(""),
        articleId: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const result = validateImagePayload(input.data, input.contentType);
      if (!result.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: IMAGE_ERROR_MESSAGES[result.error],
        });
      }

      const { url } = await storagePut(
        buildImageKey(result.type, input.articleId),
        result.bytes,
        result.type
      );
      if (input.articleId) {
        const existing = await getArticleById(input.articleId);
        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Nota no encontrada",
          });
        }
        const variants = await requiredImageVariantsForPublication({
          id: existing.id,
          numeroNota: existing.numeroNota,
          imageUrl: url,
        });
        await updateArticle(input.articleId, {
          imageUrl: url,
          ...variants,
        } as never);
      }
      return { url };
    }),

  /**
   * Stores a video the editor picked from their own device.
   *
   * Same authorised base64 path as the cover image, with a wider input cap: 64 MB
   * of video is roughly 86 MB once base64-encoded. Longer material belongs on
   * YouTube, which is why the editor can paste a link instead.
   */
  uploadArticleVideo: adminProcedure
    .input(
      z.object({
        data: z.string().min(1).max(90_000_000),
        contentType: z.string().max(100).default(""),
        articleId: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const result = validateVideoPayload(input.data, input.contentType);
      if (!result.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: VIDEO_ERROR_MESSAGES[result.error],
        });
      }

      const { url } = await storagePut(
        buildVideoKey(result.type, input.articleId),
        result.bytes,
        result.type
      );
      if (input.articleId) {
        await updateArticle(input.articleId, { videoUrl: url });
      }
      return { url };
    }),

  /* ----------------------------- Subscribers ----------------------------- */

  subscribers: adminProcedure
    .input(
      z.object({
        page: z.number().int().min(1).max(500).default(1),
        pageSize: z.number().int().min(10).max(200).default(50),
      })
    )
    .query(({ input }) =>
      listSubscribers(input.pageSize, (input.page - 1) * input.pageSize)
    ),

  deleteSubscriber: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await removeSubscriber(input.id);
      return { success: true } as const;
    }),

  /* --------------------------- Contact messages --------------------------- */

  messages: adminProcedure
    .input(
      z.object({
        page: z.number().int().min(1).max(500).default(1),
        pageSize: z.number().int().min(10).max(100).default(30),
      })
    )
    .query(({ input }) =>
      listContactMessages(input.pageSize, (input.page - 1) * input.pageSize)
    ),

  markMessageRead: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await markContactMessageRead(input.id);
      return { success: true } as const;
    }),

  deleteMessage: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await deleteContactMessage(input.id);
      return { success: true } as const;
    }),

  /* ------------------------------- Settings ------------------------------- */

  config: adminProcedure.query(() => getConfigMap()),

  updateConfig: adminProcedure
    .input(editableConfigSchema)
    .mutation(async ({ input }) => {
      const values: Record<string, string> = {};
      for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) values[key] = String(value);
      }
      await setConfigValues(values);
      return { success: true, updated: Object.keys(values) };
    }),

  /* ------------------------------ Automation ------------------------------ */

  automationRuns: adminProcedure.query(() => listAutomationRuns(20)),

  /**
   * Manually triggers the newsroom for the selected sections. Kept small by
   * default so the request finishes inside the serverless timeout.
   */
  runAutomation: adminProcedure
    .input(
      z.object({
        sections: z.array(sectionSchema).min(1).max(8),
        perSection: z.number().int().min(1).max(3).default(3),
        // No default: an omitted value must fall through to the stored
        // preference instead of silently re-enabling illustration.
        withImages: z.boolean().optional(),
        /** Omitted means "use the stored autoPublish preference". */
        autoPublish: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const runId = await startAutomationRun("manual");
      try {
        const { results, created, published, held, skipped } =
          await runNewsroom({
            slot: "manual",
            sections: input.sections,
            perSection: input.perSection,
            withImages: input.withImages,
            autoPublish: input.autoPublish,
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
        return {
          created,
          published,
          held,
          skipped,
          results,
          slot: SLOT_LABELS.manual,
        };
      } catch (error) {
        if (runId) {
          await finishAutomationRun(runId, {
            status: "failed",
            articlesCreated: 0,
            sectionsProcessed: 0,
            detail: error instanceof Error ? error.message : String(error),
          });
        }
        throw error;
      }
    }),

  /**
   * Bulk approve every pending draft with a rating at or above the threshold.
   *
   * Notes with no cover are skipped rather than rejected: they are waiting for
   * the editor's photograph, not for a verdict, and throwing here would abort the
   * whole batch over one uncovered row.
   */
  approvePending: adminProcedure
    .input(z.object({ minRating: ratingSchema.default(3) }))
    .mutation(async ({ input }) => {
      const { items } = await listArticlesForAdmin({
        status: "pending",
        limit: 60,
      });
      let approved = 0;
      let sinImagen = 0;
      for (const item of items) {
        if (item.rating < input.minRating) continue;
        if ((item.imageUrl ?? "").trim() === "") {
          sinImagen += 1;
          continue;
        }
        {
          await updateArticle(item.id, {
            status: "published",
            publishedAt: item.publishedAt ?? new Date(),
          });
          approved += 1;
        }
      }
      return { approved, sinImagen };
    }),

  /** Ensures the promo settings point at the generated CloudLearningCenter art. */
  seedPromoImage: adminProcedure
    .input(z.object({ imageUrl: z.string().max(600) }))
    .mutation(async ({ input }) => {
      await setConfigValues({ [CONFIG_KEYS.promoImageUrl]: input.imageUrl });
      return { success: true } as const;
    }),
});
