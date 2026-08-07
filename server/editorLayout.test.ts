/**
 * The video panel has to be findable in the note editor.
 *
 * It was reported missing while being present in the shipped bundle: the panel
 * was last in a side column that ended within the first screen, and everything
 * below it was body text — so scrolling to look for it scrolled right past it.
 * These checks pin the layout decisions that fix that.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const editor = readFileSync(
  join(process.cwd(), "client/src/pages/admin/ArticleEditor.tsx"),
  "utf8"
);

describe("el panel de video existe en el editor", () => {
  it("tiene rotulo, campo, boton de subir y boton de quitar", () => {
    expect(editor).toContain("Video (opcional)");
    expect(editor).toContain("Subir un video");
    expect(editor).toContain("Quitar el video");
    expect(editor).toContain("uploadArticleVideo");
  });

  it("acepta solo los formatos que los navegadores reproducen", () => {
    expect(editor).toContain('accept="video/mp4,video/webm"');
  });
});

describe("el panel se puede encontrar en una nota larga", () => {
  it("la columna de ajustes acompania el desplazamiento", () => {
    expect(editor).toMatch(/lg:sticky lg:top-6 lg:self-start/);
  });

  it("la columna de ajustes NO tiene desplazamiento propio", () => {
    // An inner scroll made the panel reachable only with the cursor over a
    // narrow column: a hidden affordance, which is what caused the report.
    expect(editor).not.toContain("lg:overflow-y-auto");
    expect(editor).not.toContain("lg:max-h-[calc(100vh-3rem)]");
  });

  it("en movil los paneles van antes del cuerpo, no al fondo", () => {
    // Body first would bury image and video under thousands of pixels of text.
    expect(editor).toContain("order-1");
    expect(editor).toContain("lg:order-2");
    expect(editor).toContain("order-2 lg:order-1");
  });
});
