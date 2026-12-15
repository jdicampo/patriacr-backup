import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const router = readFileSync("server/routers/editor.ts", "utf8");
const workspace = readFileSync(
  "client/src/pages/editor/EditorArticle.tsx",
  "utf8"
);

describe("ficha completa para editor restringido", () => {
  it("acepta metadatos, fuente y medios al crear o guardar", () => {
    for (const field of [
      "imageUrl",
      "videoUrl",
      "relatedSocialUrl",
      "author",
      "tags",
      "socialCopy",
      "sourceName",
      "sourceUrl",
    ]) {
      expect(router).toContain(`${field}: z.string()`);
    }
    expect(router).toContain("normalizeSocialEmbedUrl(input.relatedSocialUrl)");
    expect(router).toContain("normalizeVideoUrl(input.videoUrl)");
    expect(router).toContain("normalizeSourceUrl(input.sourceUrl)");
  });

  it("mantiene la publicación y calificación fuera del alcance del editor", () => {
    const inputBlock = router.slice(
      router.indexOf("const editorArticleInput"),
      router.indexOf("async function getEditorEmail")
    );
    expect(inputBlock).not.toContain("status:");
    expect(inputBlock).not.toContain("rating:");
    expect(router).toContain('status: "trabajada"');
    expect(router).not.toContain("setStatus: editorProcedure");
  });

  it("autoriza cargas solo para la nota asignada al correo de la sesión", () => {
    const imageUpload = router.slice(
      router.indexOf("uploadArticleImage: editorProcedure"),
      router.indexOf("uploadArticleVideo: editorProcedure")
    );
    const videoUpload = router.slice(
      router.indexOf("uploadArticleVideo: editorProcedure")
    );
    expect(imageUpload).toContain(
      "getActiveAssignedArticle(input.articleId, email)"
    );
    expect(imageUpload).toContain("validateImagePayload");
    expect(imageUpload).toContain("createImageVariantsIfPossible");
    expect(videoUpload).toContain(
      "getActiveAssignedArticle(input.articleId, email)"
    );
    expect(videoUpload).toContain("validateVideoPayload");
    expect(videoUpload).toContain('status: "trabajada"');
  });

  it("muestra los campos y cargas necesarios sin exponer acciones de publicación", () => {
    for (const label of [
      "Imagen destacada",
      "Subir una imagen",
      "Video (opcional)",
      "Subir un video",
      "Fuente (dominio)",
      "Enlace de fuente (interno)",
      "Post para redes sociales",
      "Copiar post",
      "Publicación relacionada (opcional)",
    ]) {
      expect(workspace).toContain(label);
    }
    expect(workspace).toContain("trpc.editor.uploadArticleImage.useMutation");
    expect(workspace).toContain("trpc.editor.uploadArticleVideo.useMutation");
    expect(workspace).toContain("copyableSocialPostText(form.socialCopy)");
    expect(workspace).not.toContain("Publicada");
    expect(workspace).not.toContain("Calificación interna");
  });

  it("ofrece MCP separado para mejorar la nota y solicitar la imagen", () => {
    expect(router).toContain("mcpImproveArticle: editorProcedure");
    expect(router).toContain("mcpGenerateSocialPost: editorProcedure");
    expect(router).toContain("mcpGenerateArticleImage: editorProcedure");
    expect(router).toContain("getActiveAssignedArticle(input.articleId, email)");
    expect(router).toContain("imagePromptFromArticle");
    expect(router).toContain("additionalPrompt: z.string().max(2_000).optional()");
    expect(workspace).toContain("trpc.editor.mcpImproveArticle.useMutation");
    expect(workspace).toContain("trpc.editor.mcpGenerateSocialPost.useMutation");
    expect(workspace).toContain("trpc.editor.mcpGenerateArticleImage.useMutation");
    expect(workspace).toContain("Mejorar nota completa");
    expect(workspace).toContain("Generar post para redes");
    expect(workspace).toContain("Solicitar imagen a OpenAI");
    expect(workspace).toContain('provider: "openai"');
    expect(workspace).not.toContain("mcpPublish");
    expect(workspace).not.toContain("mcpRate");
  });
});
