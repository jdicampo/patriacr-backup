/**
 * tRPC surface for the `/crearnoticia` desk.
 *
 * The flow is deliberately split into three explicit steps instead of one big
 * "publish this link" call, because each step is something the editor must be
 * able to see and correct:
 *
 *   subirArchivo → puts an upload in S3 and, for publishable images, runs the
 *                  anti-screenshot check right there so the editor learns the
 *                  file is unusable before writing anything.
 *   extraer      → reads the real facts out of the link / screenshot / video.
 *   publicar     → writes the note from those facts, resolves the cover, and
 *                  stores it.
 *
 * Two invariants are enforced on the server, not just in the UI:
 *
 *   1. Evidence never becomes published media. The screenshot and video from the
 *      source section are read for their facts and then dropped; they can never
 *      reach `imageUrl` or `videoUrl`.
 *   2. A publishable image is rejected when it looks like a screen capture.
 */

import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  CONFIG_KEYS,
  SECTION_KEYS,
  normalizeSourceName,
} from "../../shared/sections";
import { adminProcedure, router } from "../_core/trpc";
import { storagePut } from "../storage";
import {
  ingestSource,
  isMetaUrl,
  META_BLOCKED_MESSAGE,
} from "../sourceIngest";
import { inspectPublishableImage } from "../screenshotDetector";
import { writeManualDraft } from "../manualWriter";
import { renderCoverImage, sanitizeBody } from "../newsroom";
import { stripOutletVoice } from "../outletVoice";
import { reviewReadability } from "../readability";
import { stripAiDisclosure } from "../aiDisclosure";
import {
  approvalReason,
  DEFAULT_REVIEW_SOURCES,
  requiresApproval,
} from "../../shared/reviewSources";
import { assessScene, buildScenePrompt } from "../scenePrompt";
import { createArticleImageVariantsFromUrl } from "../imageVariants";
import { normalizeSocialEmbedUrl } from "../../shared/socialEmbed";
import {
  buildUniqueSlug,
  getConfigMap,
  insertArticle,
  updateArticle,
} from "../newsroomDb";

const sectionSchema = z.enum(SECTION_KEYS);

/** What the upload is for. Drives the anti-screenshot policy. */
const purposeSchema = z.enum([
  /** Evidence of the source: read for facts, never published. */
  "fuente-imagen",
  "fuente-video",
  /** Media the editor wants readers to see. */
  "publicar-imagen",
  "publicar-video",
]);

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;

const extensionFor = (contentType: string, fallback: string): string => {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
  };
  return map[contentType.toLowerCase()] ?? fallback;
};

const slugForFile = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "archivo";

export const crearNoticiaRouter = router({
  /**
   * Stores an upload and returns its public path.
   *
   * For `publicar-imagen` the anti-screenshot check runs immediately and a
   * rejected file is reported as such — the URL is still returned so the editor
   * can look at what was rejected, but `aceptada` is false and the publish step
   * will refuse it again.
   */
  subirArchivo: adminProcedure
    .input(
      z.object({
        purpose: purposeSchema,
        fileName: z.string().min(1).max(300),
        contentType: z.string().min(3).max(120),
        /** Base64 payload without the data-URL prefix. */
        data: z.string().min(16),
      })
    )
    .mutation(async ({ input }) => {
      const isVideo = input.purpose.endsWith("video");
      const expected = isVideo ? "video/" : "image/";
      if (!input.contentType.toLowerCase().startsWith(expected)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: isVideo
            ? "El archivo debe ser un video."
            : "El archivo debe ser una imagen.",
        });
      }

      let buffer: Buffer;
      try {
        buffer = Buffer.from(input.data, "base64");
      } catch {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No se pudo leer el archivo enviado.",
        });
      }

      const limit = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (buffer.byteLength === 0 || buffer.byteLength > limit) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `El archivo debe pesar entre 1 byte y ${Math.round(limit / 1024 / 1024)} MB.`,
        });
      }

      const ext = extensionFor(input.contentType, isVideo ? "mp4" : "jpg");
      const folder = input.purpose.startsWith("fuente")
        ? "crearnoticia/fuente"
        : "crearnoticia/publicar";
      const key = `${folder}/${slugForFile(input.fileName)}.${ext}`;

      const { url } = await storagePut(key, buffer, input.contentType);

      // Only publishable images go through the capture check. Evidence is
      // *expected* to be a screenshot, and publishable video is judged by the
      // editor in the preview player.
      if (input.purpose === "publicar-imagen") {
        const verdict = await inspectPublishableImage(url, input.fileName);
        return {
          url,
          fileName: input.fileName,
          aceptada: !verdict.isScreenshot,
          revision: verdict,
        };
      }

      return {
        url,
        fileName: input.fileName,
        aceptada: true,
        revision: null,
      };
    }),

  /**
   * Re-runs the capture check on an image the editor supplied as a URL rather
   * than an upload.
   */
  revisarImagen: adminProcedure
    .input(
      z.object({
        imageUrl: z.string().min(4).max(1000),
        fileName: z.string().max(300).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const verdict = await inspectPublishableImage(
        input.imageUrl.trim(),
        input.fileName
      );
      return { aceptada: !verdict.isScreenshot, revision: verdict };
    }),

  /**
   * Reads the real facts from the source material and drafts the note.
   *
   * The link is always attempted first; the uploaded screenshot and video are
   * fallbacks. When nothing can be read the procedure fails with an honest
   * explanation instead of letting the model invent a story.
   */
  extraer: adminProcedure
    .input(
      z.object({
        link: z.string().max(1200).optional(),
        /** Public path of the source screenshot (evidence only). */
        screenshotUrl: z.string().max(1000).optional(),
        /** Public path of the source video (evidence only). */
        videoUrl: z.string().max(1000).optional(),
        /** Text pasted by hand when nothing else can be read. */
        pastedText: z.string().max(20000).optional(),
        section: sectionSchema.optional(),
      })
    )
    .mutation(async ({ input }) => {
      const link = input.link?.trim() ?? "";
      const hasEvidence = Boolean(
        input.screenshotUrl || input.videoUrl || (input.pastedText ?? "").trim()
      );

      if (!link && !hasEvidence) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Aporte el enlace de la noticia o, si no lo tiene, un pantallazo o un video de la fuente.",
        });
      }

      // Warn early about Meta links so the message is actionable even when a
      // screenshot rescues the extraction.
      const metaLink = Boolean(link) && isMetaUrl(link);

      const brief = await ingestSource({
        link: link || undefined,
        screenshotUrl: input.screenshotUrl,
        videoUrl: input.videoUrl,
        pastedText: input.pastedText,
      });

      if (brief.problem || !brief.facts) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            brief.problem ??
            (metaLink
              ? META_BLOCKED_MESSAGE
              : "No se pudo leer el material de la fuente."),
        });
      }

      const draft = await writeManualDraft({
        headline: brief.headline,
        facts: brief.facts,
        sourceName: brief.sourceName,
        section: input.section,
      });

      // The scene is offered to the editor so the "generate cover" checkbox can
      // show what it would be drawing, and be disabled when it would only be
      // guessing.
      const sceneCheck = assessScene(brief.scene ?? "");

      return {
        draft,
        fuente: {
          kind: brief.kind,
          headline: brief.headline,
          sourceName: normalizeSourceName(brief.sourceName) || brief.sourceName,
          sourceUrl: brief.sourceUrl,
          publishedAt: brief.publishedAt ?? null,
          /** Facts kept so the editor can audit what the note was built from. */
          facts: brief.facts,
        },
        /**
         * What the source material looked like, and whether that is enough to
         * recreate as a cover image.
         */
        escena: {
          descripcion: sceneCheck.cleaned,
          disponible: sceneCheck.usable,
          motivo: sceneCheck.reason,
        },
        aviso:
          brief.warning ??
          (metaLink && brief.kind !== "link" ? META_BLOCKED_MESSAGE : null),
      };
    }),

  /**
   * Stores the reviewed note.
   *
   * Cover resolution order: the editor's own verified image, then a freely
   * licensed photograph of the people named in the story, then faceless context
   * artwork. The source screenshot is never in that list.
   */
  publicar: adminProcedure
    .input(
      z.object({
        title: z.string().min(6).max(290),
        description: z.string().min(10).max(800),
        body: z.string().min(40),
        section: sectionSchema,
        rating: z.number().int().min(1).max(5).default(3),
        tags: z.string().max(290).optional(),
        sourceName: z.string().max(160).optional(),
        sourceUrl: z.string().max(1200).optional(),
        /** Editor-supplied cover. Re-checked here; the UI is not the gate. */
        imageUrl: z.string().max(1000).optional(),
        imageFileName: z.string().max(300).optional(),
        /** Editor-supplied publishable video. */
        videoUrl: z.string().max(1000).optional(),
        /** Optional public Facebook or Instagram post readers may view in the note. */
        relatedSocialUrl: z.string().max(1000).optional(),
        /** Prompt for the fallback artwork when no image is supplied. */
        imagePrompt: z.string().max(1200).optional(),
        /**
         * Editor asked for the cover to be generated from the scene the source
         * material showed. Ignored when an own image is supplied.
         */
        generarDesdeEscena: z.boolean().default(false),
        /** Scene description returned by `extraer`, echoed back by the UI. */
        escena: z.string().max(1200).optional(),
        people: z.array(z.string().max(120)).max(5).default([]),
        publicar: z.boolean().default(true),
      })
    )
    .mutation(async ({ input }) => {
      // The editor's draft comes from the source article, so the outlet's own
      // byline references ("UNIVERSIDAD tuvo acceso") are rewritten here too.
      const sourceDomain = normalizeSourceName(input.sourceName ?? "");
      // And so is the source's own AI disclosure: on a PatriaCR page it reads as
      // ours, and that notice belongs once in the footer.
      const cleanBody = stripAiDisclosure(
        stripOutletVoice(sanitizeBody(input.body), sourceDomain)
      );
      const cleanDescription = stripAiDisclosure(
        stripOutletVoice(sanitizeBody(input.description), sourceDomain)
      ).slice(0, 800);
      const cleanTitle = input.title.trim().slice(0, 290);
      const relatedSocial = normalizeSocialEmbedUrl(input.relatedSocialUrl);
      if (!relatedSocial.ok) {
        throw new TRPCError({ code: "BAD_REQUEST", message: relatedSocial.message });
      }

      if (cleanBody.length < 40) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "El cuerpo de la nota quedo vacio tras limpiar los enlaces.",
        });
      }

      // Same readability pass as the automated flow: a note created from a link
      // is written from a specialist source and needs its jargon explained too.
      const review = await reviewReadability({
        title: cleanTitle,
        description: cleanDescription,
        body: cleanBody,
      });
      const title = review.rewritten?.title.trim().slice(0, 290) ?? cleanTitle;
      const description =
        review.rewritten?.description.slice(0, 800) ?? cleanDescription;
      const body = review.rewritten?.body ?? cleanBody;

      let imageUrl = input.imageUrl?.trim() || "";
      let imageSource: "free-photo" | "generated" | null = null;
      let imageCredit: string | null = null;
      let imageLicense: string | null = null;
      let imageSourceUrl: string | null = null;

      // The publish step re-runs the capture check. A caller that skipped the
      // upload-time check, or an editor who pasted a URL by hand, must not be
      // able to slip a screenshot onto the front page.
      if (imageUrl) {
        const verdict = await inspectPublishableImage(
          imageUrl,
          input.imageFileName
        );
        if (verdict.isScreenshot) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `La imagen no se puede publicar. ${verdict.reason}`,
          });
        }
      }

      const config = await getConfigMap();
      const mayIllustrate =
        (config[CONFIG_KEYS.imageGenerationEnabled] ?? "false") === "true";

      // No editor image. The newsroom used to illustrate it here; that is now off
      // by editorial decision, so the note is stored uncovered and waits for the
      // editor's own photograph. The generated-scene checkbox is honoured only
      // while illustration is enabled.
      if (!imageUrl && mayIllustrate) {
        // When the editor ticked the box, the cover recreates the scene the
        // source showed instead of illustrating the headline in the abstract.
        // `people` is deliberately dropped in that mode: pulling a free
        // portrait would abandon the scene the editor asked for.
        const scene = input.escena?.trim() ?? "";
        const useScene = input.generarDesdeEscena && assessScene(scene).usable;

        const cover = await renderCoverImage(
          {
            imagePrompt: useScene
              ? buildScenePrompt(scene, title)
              : input.imagePrompt?.trim() ||
                `Editorial establishing shot illustrating the context of this news story: ${title}`,
            title,
            people: useScene ? [] : input.people,
            // Identity check for the portrait path: without the story's own
            // words a namesake can be published as the newsmaker.
            body,
            description,
          },
          input.section
        );
        if (cover) {
          imageUrl = cover.url;
          imageSource = cover.provenance;
          imageCredit = cover.credit ?? null;
          imageLicense = cover.license ?? null;
          imageSourceUrl = cover.sourcePage ?? null;
        }
      }

      const slug = await buildUniqueSlug(title);
      // Same source gate as the automated flow. An editor pasting a link from
      // nacion.com or crhoy.com is not the approval the rule asks for: the note
      // is written by a model from that outlet's text, so it lands in the queue
      // to be read before it is public.
      const source = normalizeSourceName(input.sourceName) || null;
      const needsApproval = requiresApproval(
        source ?? input.sourceUrl,
        config[CONFIG_KEYS.reviewSources] ?? DEFAULT_REVIEW_SOURCES
      );
      // No cover, no publication: the editor attaches the photograph, and a note
      // without one on the front page is exactly what this change avoids.
      const goLive = input.publicar && !needsApproval && Boolean(imageUrl);

      // A note remains pending until any supplied cover has its responsive WebP
      // derivatives. This keeps direct creation from bypassing the same gate as
      // the standard editor.
      const id = await insertArticle({
        slug,
        title,
        description,
        body,
        imageUrl: imageUrl || null,
        imagePrompt:
          input.generarDesdeEscena && input.escena?.trim()
            ? input.escena.trim().slice(0, 1000)
            : input.imagePrompt?.trim() || null,
        imageSource,
        imageCredit,
        imageLicense,
        imageSourceUrl,
        videoUrl: input.videoUrl?.trim() || null,
        relatedSocialUrl: relatedSocial.url,
        section: input.section,
        rating: input.rating,
        status: "pending",
        publishedAt: null,
        factCheckNote:
          [
            needsApproval ? approvalReason(source ?? input.sourceUrl) : "",
            imageUrl ? "" : "Falta la imagen: subala antes de publicar.",
          ]
            .filter(Boolean)
            .join(" ") || null,
        origin: "manual",
        author: "Redacción PatriaCR",
        sourceName: source,
        sourceUrl: input.sourceUrl?.trim() || null,
        tags: input.tags?.trim() || null,
      });

      let variantsReady = false;
      if (id && imageUrl) {
        try {
          const variants = await createArticleImageVariantsFromUrl(imageUrl, id);
          await updateArticle(id, variants);
          variantsReady = true;
        } catch (error) {
          console.warn(
            "[Image variants] No se pudo optimizar la portada de creación rápida",
            id,
            error
          );
        }
      }
      const published = Boolean(goLive && variantsReady && id);
      if (published && id) {
        await updateArticle(id, { status: "published", publishedAt: new Date() });
      }

      return {
        id,
        slug,
        status: published ? "published" : "pending",
        heldForApproval: needsApproval,
        /** True when the note waits only because it has no cover image. */
        heldForImage: !imageUrl,
        heldForOptimization: Boolean(goLive && imageUrl && !variantsReady),
      } as const;
    }),
});
