import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { normalizeSourceName, SECTION_KEYS } from "../../shared/sections";
import { normalizeSocialEmbedUrl } from "../../shared/socialEmbed";
import { normalizeEmail } from "../../shared/editorAccess";
import type { MCPProvider } from "../../shared/mcpModels";
import { editorProcedure, router } from "../_core/trpc";
import { callMCPTool } from "../MCPConnexions";
import { imagePromptFromArticle } from "../openaiEditorial";
import {
  buildImageKey,
  IMAGE_ERROR_MESSAGES,
  validateImagePayload,
} from "../imageUpload";
import { createArticleImageVariantsFromUrl } from "../imageVariants";
import { sanitizeBody } from "../newsroom";
import {
  buildUniqueSlug,
  getArticleById,
  insertArticle,
  listArticlesAssignedToEditor,
  updateArticle,
} from "../newsroomDb";
import { storagePut } from "../storage";
import {
  buildVideoKey,
  normalizeVideoUrl,
  validateVideoPayload,
  VIDEO_ERROR_MESSAGES,
} from "../videoUpload";

const editorArticleInput = z.object({
  title: z.string().min(6).max(290),
  description: z.string().min(10).max(800),
  body: z.string().min(40),
  section: z.enum(SECTION_KEYS),
  imageUrl: z.string().max(1000).optional(),
  videoUrl: z.string().max(1000).optional(),
  relatedSocialUrl: z.string().max(1000).optional(),
  author: z.string().max(120).optional(),
  tags: z.string().max(290).optional(),
  socialCopy: z.string().max(5000).optional(),
  sourceName: z.string().max(160).optional(),
  sourceUrl: z.string().max(1200).optional(),
});

type EditorArticleInput = z.infer<typeof editorArticleInput>;

async function getEditorEmail(
  email: string | null | undefined
): Promise<string> {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "La cuenta de Manus debe tener un correo para trabajar notas.",
    });
  }
  return normalized;
}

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
  for (const candidate of [text, text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)]) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try the next possible JSON boundary.
    }
  }
  throw new Error("La respuesta no contiene un objeto JSON válido.");
}

function normalizeSourceUrl(value: string | undefined): string | null {
  const raw = value?.trim() ?? "";
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("unsupported protocol");
    }
    parsed.hash = "";
    return parsed.toString();
  } catch {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "La fuente debe ser un enlace completo que inicie con http:// o https://.",
    });
  }
}

function normalizeEditorArticleInput(input: EditorArticleInput) {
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
  return {
    title: input.title.trim(),
    description: sanitizeBody(input.description).slice(0, 800),
    body: sanitizeBody(input.body),
    section: input.section,
    imageUrl: input.imageUrl?.trim() || null,
    videoUrl: video.url || null,
    relatedSocialUrl: relatedSocial.url,
    author: input.author?.trim() || "Redacción PatriaCR",
    tags: input.tags?.trim() || null,
    socialCopy: input.socialCopy?.trim() || null,
    sourceName: normalizeSourceName(input.sourceName) || null,
    sourceUrl: normalizeSourceUrl(input.sourceUrl),
  };
}

async function createImageVariantsIfPossible(
  articleId: number,
  articleReference: number | null | undefined,
  imageUrl: string | null
) {
  if (!imageUrl) return;
  try {
    const variants = await createArticleImageVariantsFromUrl(
      imageUrl,
      articleReference ?? articleId
    );
    await updateArticle(articleId, variants as never);
  } catch (error) {
    // A worked note can retain an editor-supplied original until an administrator
    // reviews it. The publication gate will still require valid variants later.
    console.warn(
      "[editor] No se pudieron crear las variantes WebP de la imagen",
      articleId,
      error
    );
  }
}

/**
 * Restricted desk for editors. Every operation derives the target email from the
 * authenticated Manus session; editors can never choose a different user's notes
 * or publish a story. Their saves are always marked as worked for an admin review.
 */
export const editorRouter = router({
  /** Creates a self-assigned, fully specified story for administrator review. */
  createArticle: editorProcedure
    .input(editorArticleInput)
    .mutation(async ({ ctx, input }) => {
      const email = await getEditorEmail(ctx.user.email);
      const article = normalizeEditorArticleInput(input);
      const id = await insertArticle({
        slug: await buildUniqueSlug(article.title),
        ...article,
        rating: 3,
        status: "trabajada",
        origin: "manual",
        assignedToEmail: email,
        assignedAt: new Date(),
        publishedAt: null,
      });
      await createImageVariantsIfPossible(id, id, article.imageUrl);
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
      const email = await getEditorEmail(ctx.user.email);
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
      const email = await getEditorEmail(ctx.user.email);
      return getActiveAssignedArticle(input.id, email);
    }),

  /** Saves all editorial fields but deliberately never accepts status or rating. */
  saveArticle: editorProcedure
    .input(editorArticleInput.extend({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const email = await getEditorEmail(ctx.user.email);
      const existing = await getActiveAssignedArticle(input.id, email);
      const article = normalizeEditorArticleInput(input);
      await updateArticle(existing.id, {
        ...article,
        slug: await buildUniqueSlug(article.title, existing.id),
        status: "trabajada",
      } as never);
      if (article.imageUrl !== existing.imageUrl) {
        await createImageVariantsIfPossible(
          existing.id,
          existing.numeroNota,
          article.imageUrl
        );
      }
      return { success: true } as const;
    }),

  mcpImproveArticle: editorProcedure
    .input(
      z.object({
        articleId: z.number().int().positive(),
        provider: z.enum(["openai", "anthropic", "deepseek"]),
        model: z.string().min(1).max(120),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(40).max(30_000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = await getEditorEmail(ctx.user.email);
      const existing = await getActiveAssignedArticle(input.articleId, email);
      const response = await callMCPTool("improve_note", {
        articleId: existing.id,
        provider: input.provider as MCPProvider,
        model: input.model,
        note: {
          title: input.title,
          description: input.description,
          body: input.body,
          source: existing.sourceUrl,
        },
      });
      try {
        const parsed = parseMcpJson(response.result);
        if (typeof parsed.title !== "string" || typeof parsed.description !== "string" || typeof parsed.body !== "string") {
          throw new Error("missing editorial fields");
        }
        return {
          title: parsed.title,
          description: parsed.description,
          body: parsed.body,
          verificationStatus: typeof parsed.verificationStatus === "string" ? parsed.verificationStatus : undefined,
          verificationNote: typeof parsed.verificationNote === "string" ? parsed.verificationNote : undefined,
        };
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "El proveedor MCP devolvió una respuesta que no se pudo leer.",
        });
      }
    }),

  mcpGenerateSocialPost: editorProcedure
    .input(
      z.object({
        articleId: z.number().int().positive(),
        provider: z.enum(["openai", "anthropic", "deepseek"]),
        model: z.string().min(1).max(120),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(40).max(30_000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = await getEditorEmail(ctx.user.email);
      const existing = await getActiveAssignedArticle(input.articleId, email);
      const response = await callMCPTool("create_social_post", {
        articleId: existing.id,
        provider: input.provider as MCPProvider,
        model: input.model,
        note: {
          title: input.title,
          description: input.description,
          body: input.body,
        },
      });
      return { socialPost: String(response.socialPost ?? "") } as const;
    }),

  mcpGenerateArticleImage: editorProcedure
    .input(
      z.object({
        articleId: z.number().int().positive(),
        provider: z.enum(["openai", "anthropic", "deepseek"]),
        model: z.string().min(1).max(120),
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        additionalPrompt: z.string().max(2_000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = await getEditorEmail(ctx.user.email);
      const existing = await getActiveAssignedArticle(input.articleId, email);
      const response = await callMCPTool("generate_image", {
        articleId: existing.id,
        provider: input.provider as MCPProvider,
        model: input.model,
        prompt: [
          imagePromptFromArticle({ title: input.title, description: input.description, body: "" }),
          input.additionalPrompt?.trim()
            ? `INSTRUCCIONES ADICIONALES DEL EDITOR:\n${input.additionalPrompt.trim()}`
            : "",
        ].filter(Boolean).join("\n\n"),
        size: "1536x1024",
      });
      const item = Array.isArray(response.image) ? response.image[0] : undefined;
      const base64 = item && typeof item === "object" && "b64_json" in item
        ? String((item as { b64_json?: unknown }).b64_json ?? "")
        : "";
      const image = validateImagePayload(base64, "image/jpeg");
      if (!image.ok) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "El proveedor MCP no devolvió una imagen JPEG utilizable.",
        });
      }
      const { url } = await storagePut(buildImageKey(image.type, existing.id), image.bytes, image.type);
      return { url } as const;
    }),

  /** Uploads a cover only after verifying that the target note belongs to the editor. */
  uploadArticleImage: editorProcedure
    .input(
      z.object({
        data: z.string().min(1).max(12_000_000),
        contentType: z.string().max(100).default(""),
        articleId: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = await getEditorEmail(ctx.user.email);
      const existing = input.articleId
        ? await getActiveAssignedArticle(input.articleId, email)
        : undefined;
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
      if (existing) {
        await updateArticle(existing.id, {
          imageUrl: url,
          status: "trabajada",
        });
        await createImageVariantsIfPossible(
          existing.id,
          existing.numeroNota,
          url
        );
      }
      return { url } as const;
    }),

  /** Uploads a compatible own video only for a note assigned to the editor. */
  uploadArticleVideo: editorProcedure
    .input(
      z.object({
        data: z.string().min(1).max(90_000_000),
        contentType: z.string().max(100).default(""),
        articleId: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = await getEditorEmail(ctx.user.email);
      const existing = input.articleId
        ? await getActiveAssignedArticle(input.articleId, email)
        : undefined;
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
      if (existing) {
        await updateArticle(existing.id, {
          videoUrl: url,
          status: "trabajada",
        });
      }
      return { url } as const;
    }),
});
