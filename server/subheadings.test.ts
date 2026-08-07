/**
 * Subheadings and bold text in the body, written with asterisks.
 *
 * The editor's instruction was literal: "poner lo que va en negrita entre *".
 * Markdown disagrees — one pair of asterisks is italic, two are bold — so these
 * checks pin down the reading that honours the intent: a marked line on its own
 * becomes a real subheading, and marked words inside a sentence come out bold,
 * never italic.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hasSubheadings, normalizeSubheadings } from "./subheadings";
import { sanitizeBody } from "./newsroom";

const read = (relative: string) =>
  readFileSync(join(process.cwd(), relative), "utf8");

describe("un subtitulo entre asteriscos se vuelve un encabezado real", () => {
  it("promueve la linea marcada, no la deja en cursiva", () => {
    const result = normalizeSubheadings(
      "Primer parrafo.\n\n*Que dice el informe*\n\nSegundo parrafo."
    );
    expect(result).toContain("## Que dice el informe");
    expect(result).not.toContain("*Que dice el informe*");
  });

  it("acepta tambien la forma de dos asteriscos", () => {
    const result = normalizeSubheadings(
      "Primer parrafo.\n\n**Las reacciones**\n\nSegundo parrafo."
    );
    expect(result).toContain("## Las reacciones");
  });

  it("quita los dos puntos finales del rotulo", () => {
    expect(normalizeSubheadings("*Las reacciones:*")).toBe("## Las reacciones");
    expect(normalizeSubheadings("*Las reacciones*:")).toBe("## Las reacciones");
  });

  it("deja el encabezado despegado del parrafo anterior", () => {
    // Without the blank line markdown folds it into the paragraph and the reader
    // sees a literal "## " in the middle of the text.
    const result = normalizeSubheadings("Primer parrafo.\n*Subtitulo*\nSigue.");
    expect(result).toContain("Primer parrafo.\n\n## Subtitulo\n\nSigue.");
  });

  it("respeta un encabezado ya escrito con almohadillas", () => {
    const body = "Parrafo.\n\n## Ya era un subtitulo\n\nOtro parrafo.";
    expect(normalizeSubheadings(body)).toBe(body);
  });

  it("es idempotente: correrlo dos veces no cambia nada", () => {
    const once = normalizeSubheadings("Parrafo.\n\n*Subtitulo*\n\nOtro.");
    expect(normalizeSubheadings(once)).toBe(once);
  });

  it("reconoce si un cuerpo trae subtitulos", () => {
    expect(hasSubheadings("Parrafo.\n\n## Subtitulo\n\nOtro.")).toBe(true);
    expect(hasSubheadings("Parrafo suelto sin divisiones.")).toBe(false);
  });
});

describe("la negrita dentro del parrafo", () => {
  it("un par de asteriscos en medio de la frase da negrita, no cursiva", () => {
    const result = normalizeSubheadings(
      "La recaudacion crecio *6,4%* en julio."
    );
    expect(result).toBe("La recaudacion crecio **6,4%** en julio.");
  });

  it("no toca lo que ya venia en negrita", () => {
    const body = "El ministro **Nogui Acosta** comparecera el martes.";
    expect(normalizeSubheadings(body)).toBe(body);
  });

  it("marca varias veces en la misma linea", () => {
    const result = normalizeSubheadings("Suben *ingresos* y bajan *gastos*.");
    expect(result).toBe("Suben **ingresos** y bajan **gastos**.");
  });

  it("una frase entera resaltada queda en negrita, no como subtitulo", () => {
    // Length is what separates a section label from an emphasised sentence.
    const long =
      "*La Fiscalia abrio el expediente contra la presidenta y el ministro por el nombramiento policial de la semana pasada*";
    const result = normalizeSubheadings(long);
    expect(result.startsWith("**")).toBe(true);
    expect(result).not.toContain("## ");
  });

  it("no inventa negritas donde hay un asterisco solitario", () => {
    const body = "El calculo usa el factor 3 * 4 para el ajuste.";
    expect(normalizeSubheadings(body)).toBe(body);
  });
});

describe("los subtitulos sobreviven la limpieza del cuerpo", () => {
  it("sanitizeBody los conserva y los normaliza", () => {
    // The body passes through link stripping, credit removal and whitespace
    // tidying before it is stored; the marks have to come out the other side.
    const body = [
      "El Ministerio de Hacienda informo un alza en la recaudacion.",
      "",
      "*Que dice el informe*",
      "",
      "La cifra crecio 6,4% en julio.",
      "",
      "**Las reacciones**",
      "",
      "El diputado pidio una comparecencia. Esto es *decisivo* para el presupuesto.",
    ].join("\n");
    const result = sanitizeBody(body);
    expect(result).toContain("## Que dice el informe");
    expect(result).toContain("## Las reacciones");
    expect(result).toContain("**decisivo**");
    expect(result).toContain("crecio 6,4% en julio");
  });

  it("no rompe una nota escrita sin ninguna marca", () => {
    const body = "Un parrafo.\n\nOtro parrafo.\n\nY el cierre.";
    expect(sanitizeBody(body)).toBe(body);
  });
});

describe("el redactor y el editor conocen la notacion", () => {
  it("el prompt pide subtitulos en las notas largas", () => {
    const newsroom = read("server/newsroom.ts");
    expect(newsroom).toContain("SUBTITULOS:");
    expect(newsroom).toContain("*Que dice el informe*");
    // A generic label divides nothing; the instruction has to say so.
    expect(newsroom).toContain("*Contexto*");
  });

  it("el revisor de legibilidad no puede borrarlos", () => {
    expect(read("server/readability.ts")).toContain(
      "Los subtitulos del cuerpo"
    );
  });

  it("el editor ve la ayuda junto al cuerpo", () => {
    const editor = read("client/src/pages/admin/ArticleEditor.tsx");
    expect(editor).toContain("Para un subtítulo");
    expect(editor).toContain("*Qué dice el informe*");
  });

  it("la nota ya tiene estilo para los subtitulos", () => {
    const css = read("client/src/index.css");
    expect(css).toContain(".article-prose h2");
    expect(css).toContain(".article-prose strong");
  });
});
