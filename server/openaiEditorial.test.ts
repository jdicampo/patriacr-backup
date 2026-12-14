import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  editorialGuard,
  editorialSystemPrompt,
  imagePromptFromArticle,
  SOCIAL_LINK_CTA,
  socialPostGuard,
  type EditorialFields,
} from "./openaiEditorial";

const source: EditorialFields = {
  title: "Costa Rica anuncia 48 nuevas becas para estudiantes",
  description:
    "El Ministerio de Educación informó que el programa entregará las ayudas durante 2026.",
  body:
    "El Ministerio de Educación informó que 48 estudiantes recibirán una beca en Costa Rica durante 2026.\n\nLa ministra Laura Gómez dijo: \"El proceso será público\". La entrega comenzará en agosto.",
};

const editor = readFileSync("client/src/pages/admin/ArticleEditor.tsx", "utf8");
const admin = readFileSync("server/routers/admin.ts", "utf8");

describe("filtro de fidelidad de OpenAI", () => {
  it("acepta una mejora que preserva hechos, cifras y citas", () => {
    const candidate = {
      title: "Costa Rica anuncia 48 becas nuevas para estudiantes",
      description:
        "El Ministerio de Educación informó que las ayudas se entregarán durante 2026.",
      body:
        "El Ministerio de Educación informó que 48 estudiantes recibirán una beca en Costa Rica durante 2026.\n\n## Entrega de las ayudas\n\nLa ministra Laura Gómez dijo: \"El proceso será público\". La entrega iniciará en agosto.",
    };
    expect(editorialGuard(source, candidate)).toBeNull();
  });

  it("rechaza una cifra nueva, cambiada o eliminada", () => {
    expect(
      editorialGuard(source, { ...source, body: source.body.replace("48", "50") })
    ).toMatch(/cifra/i);
  });

  it("rechaza cuando se pierde una cita textual", () => {
    expect(
      editorialGuard(source, {
        ...source,
        body: source.body.replace('"El proceso será público"', "que el proceso sería público"),
      })
    ).toMatch(/cita/i);
  });

  it("rechaza una persona o institución nueva", () => {
    expect(
      editorialGuard(source, {
        ...source,
        body: `${source.body}\n\nLa Universidad Nacional acompañará el programa.`,
      })
    ).toMatch(/nombre|institución/i);
  });

  it("rechaza una versión que se vuelve un resumen", () => {
    expect(editorialGuard(source, { ...source, body: "Habrá becas." })).toMatch(
      /cifra|acortó/i
    );
  });
});

describe("post de redes", () => {
  const valid = [
    "Costa Rica abrirá 48 becas para estudiantes durante 2026.",
    "",
    SOCIAL_LINK_CTA,
    "",
    "#CostaRica #Educacion #Noticias",
  ].join("\n");

  it("acepta la llamada al enlace antes de tres a cinco etiquetas", () => {
    expect(socialPostGuard(source, valid)).toBeNull();
  });

  it("rechaza un enlace incrustado", () => {
    expect(socialPostGuard(source, valid.replace(SOCIAL_LINK_CTA, `${SOCIAL_LINK_CTA} https://x.com`))).toMatch(
      /enlace/i
    );
  });

  it("rechaza una cifra que no aparece en la nota", () => {
    expect(socialPostGuard(source, valid.replace("48", "900"))).toMatch(/cifra/i);
  });

  it("rechaza etiquetas antes de la llamada al enlace", () => {
    expect(socialPostGuard(source, valid.replace("#CostaRica ", "").replace("\n\n#Educacion", "\n\n#Educacion"))).toMatch(
      /etiquetas/i
    );
  });
});

describe("contrato con OpenAI", () => {
  it("exige negrita con doble asterisco y subtítulos ##", () => {
    const prompt = editorialSystemPrompt();
    expect(prompt).toContain("**doble asterisco**");
    expect(prompt).toContain("## al inicio");
  });

  it("incluye las reglas contra inventar personas, texto y logos en la imagen", () => {
    const prompt = imagePromptFromArticle(source);
    expect(prompt).toContain(source.body);
    expect(prompt).toMatch(/rostros identificables/i);
    expect(prompt).toMatch(/logotipos/i);
    expect(prompt).toMatch(/sin texto/i);
    expect(prompt).toMatch(/no muestres personas, rostros, siluetas ni cuerpos/i);
  });

  it("deja el nuevo artículo pendiente de aprobación", () => {
    expect(admin).toContain('status: statusSchema.default("pending")');
    expect(editor).toContain('status: "pending"');
  });

  it("ofrece la solicitud manual debajo de la imagen", () => {
    const imagePanel = editor.slice(
      editor.indexOf("Asistencia editorial por MCP"),
      editor.indexOf("<section className=\"space-y-4 clc-panel p-5\">")
    );
    expect(imagePanel).toContain("Solicitar imagen");
    expect(imagePanel).toContain("title: form.title.trim()");
    expect(imagePanel).toContain("description: form.description.trim()");
    const imageCall = editor.slice(
      editor.indexOf("mcpGenerateImage.mutate"),
      editor.indexOf("mcpGenerateImage.mutate") + 500
    );
    expect(imageCall).not.toContain("body: form.body.trim()");
  });

  it("ofrece botones separados para mejorar nota y generar post", () => {
    expect(editor).toContain("Mejorar nota");
    expect(editor).toContain("Generar post");
    expect(admin).toContain("improveArticleWriting");
    expect(admin).toContain("generateSocialPost");
  });

  it("permite una portada basada solo en título y descripción", () => {
    const prompt = imagePromptFromArticle({
      title: source.title,
      description: source.description,
      body: "",
    });
    expect(prompt).toContain(source.title);
    expect(prompt).toContain(source.description);
    expect(prompt).not.toContain("CUERPO COMPLETO:");
  });

  it("el procedimiento de portada no exige el cuerpo completo", () => {
    const imageProcedure = admin.slice(
      admin.indexOf("generateArticleImage"),
      admin.indexOf("mcpImproveArticle")
    );
    expect(imageProcedure).toContain("title: z.string().min(6).max(290)");
    expect(imageProcedure).toContain("description: z.string().min(10).max(800)");
    expect(imageProcedure).not.toContain("body: z.string()");
  });

  it("no guarda una propuesta hasta que el editor pulsa Guardar", () => {
    const proposal = editor.slice(
      editor.indexOf("const improveWriting"),
      editor.indexOf("const uploadImage")
    );
    expect(proposal).toContain("update({");
    expect(proposal).not.toContain("updateArticle.mutate");
    expect(proposal).not.toContain("createArticle.mutate");
  });

  it("incluye un área editable para revisar el post", () => {
    expect(editor).toContain('id="socialCopy"');
    expect(editor).toContain("Ver la nota en el siguiente link:");
  });

  it("permite agregar instrucciones adicionales al prompt de imagen MCP", () => {
    expect(editor).toContain('id="mcpImagePrompt"');
    expect(editor).toContain("prompt: mcpImagePrompt.trim() || undefined");
    expect(admin).toContain("prompt: z.string().max(2_000).optional()");
    expect(admin).toContain("INSTRUCCIONES ADICIONALES DEL EDITOR:");
  });
});
