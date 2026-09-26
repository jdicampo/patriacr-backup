import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { SECTION_KEYS } from "../../shared/sections";
import { editorProcedure, router } from "../_core/trpc";
import { normalizeEmail } from "../../shared/editorAccess";
import { sanitizeBody } from "../newsroom";
import {
  buildUniqueSlug,
  getArticleById,
  insertArticle,
  listArticlesAssignedToEditor,
  updateArticle,
} from "../newsroomDb";

async function getActiveAssignedArticle(articleId: number, email: string) {
  const article = await getArticleById(articleId);
  if (!article) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Nota no encontrada" });
  }
  if (article.assignedToEmail !== normalizeEmail(email)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Esta nota no está asignada a su cuenta.",
    });
  }
  if (article.status === "published" || article.status === "rejected") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Esta nota ya no está disponible para trabajo editorial.",
    });
  }
  return article;
}

/**
 * Read-only desk for restricted editors. Every query derives the target email
 * from the authenticated Manus session; a caller cannot submit another user's
 * email or retrieve the general newsroom queue.
 */
export const editorRouter = router({
  /** Creates a self-assigned draft for an editor; it always awaits admin review. */
  createArticle: editorProcedure
    .input(
      z.object({
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(40),
        section: z.enum(SECTION_KEYS),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = normalizeEmail(ctx.user.email);
      if (!email) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "La cuenta de Manus debe tener un correo para crear una nota.",
        });
      }
      const title = input.title.trim();
      const id = await insertArticle({
        slug: await buildUniqueSlug(title),
        title,
        description: sanitizeBody(input.description).slice(0, 800),
        body: sanitizeBody(input.body),
        section: input.section,
        rating: 3,
        status: "trabajada",
        origin: "manual",
        assignedToEmail: email,
        assignedAt: new Date(),
        author: ctx.user.name?.trim() || "Redacción PatriaCR",
        imageUrl: null,
        videoUrl: null,
        relatedSocialUrl: null,
        sourceName: null,
        sourceUrl: null,
        sourcePublishedAt: null,
        tags: null,
        socialCopy: null,
        publishedAt: null,
      });
      return { id, success: true } as const;
    }),

  assignedArticles: editorProcedure
    .input(
      z.object({
        page: z.number().int().min(1).max(500).default(1),
        pageSize: z.number().int().min(5).max(100).default(50),
      })
    )
    .query(async ({ ctx, input }) => {
      const email = ctx.user.email;
      if (!email) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "La cuenta de Manus debe tener un correo para acceder a las notas asignadas.",
        });
      }
      const { items, total } = await listArticlesAssignedToEditor({
        email,
        limit: input.pageSize,
        offset: (input.page - 1) * input.pageSize,
      });
      return { items, total, page: input.page, pageSize: input.pageSize };
    }),

  article: editorProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const email = ctx.user.email;
      if (!email) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "La cuenta de Manus debe tener un correo para acceder a las notas.",
        });
      }
      return getActiveAssignedArticle(input.id, email);
    }),

  /** Saves an editor's work and marks their own assigned story as worked. */
  saveArticle: editorProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(40),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = ctx.user.email;
      if (!email) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "La cuenta de Manus debe tener un correo para guardar una nota.",
        });
      }
      const existing = await getActiveAssignedArticle(input.id, email);
      const title = input.title.trim();
      await updateArticle(existing.id, {
        title,
        description: sanitizeBody(input.description).slice(0, 800),
        body: sanitizeBody(input.body),
        slug: await buildUniqueSlug(title, existing.id),
        status: "trabajada",
      });
      return { success: true } as const;
    }),
});
