/**
 * The AI disclosure belongs to the site, not to each story.
 *
 * The editor asked that no individual note carry a label saying it was made
 * with AI assistance: a single line of fine print in the footer covers the whole
 * publication instead. These checks fail if the label creeps back into anything
 * a reader sees inside a story.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) =>
  readFileSync(join(process.cwd(), relative), "utf8");

const articlePage = read("client/src/pages/Article.tsx");
const footer = read("client/src/components/SiteFooter.tsx");
const homePage = read("client/src/pages/Home.tsx");
const sectionPage = read("client/src/pages/Section.tsx");
const archivePage = read("client/src/pages/Archive.tsx");
const cards = read("client/src/components/ArticleCards.tsx");

/** Anything that would read, to a visitor, as "this note was made by a machine". */
const AI_LABEL = /(inteligencia artificial|generad[oa]s? (?:con|por) IA|asistid[oa] por IA|creada por patriacr)/i;

/**
 * The footer wraps its copy across lines, so "inteligencia\n artificial" would
 * not match a single-space pattern. Collapsing whitespace first keeps the checks
 * about the wording rather than about how the JSX happens to be wrapped.
 */
const flat = (source: string): string => source.replace(/\s+/g, " ");

describe("la nota no declara asistencia de inteligencia artificial", () => {
  it("ninguna vista de lectura lleva la etiqueta", () => {
    for (const view of [
      articlePage,
      homePage,
      sectionPage,
      archivePage,
      cards,
    ]) {
      expect(flat(view)).not.toMatch(AI_LABEL);
    }
  });

  it("el pie de foto de una portada propia ya no dice como se hizo", () => {
    expect(articlePage).toContain("Imagen de patriacr.com, con fines ilustrativos.");
    expect(articlePage).not.toContain("Imagen creada por patriacr.com");
  });

  it("la atribucion de fuente sigue intacta", () => {
    // Removing the AI label must not take the source credit with it.
    expect(articlePage).toContain("Esta nota se elaboro a partir de una publicacion de");
  });
});

describe("el aviso vive una sola vez, en el pie de pagina", () => {
  it("el pie declara el uso de herramientas tecnologicas", () => {
    expect(flat(footer)).toMatch(AI_LABEL);
    expect(flat(footer)).toContain("revisión editorial");
  });

  it("va en el cuerpo de letra mas pequenio de la pagina", () => {
    // 10px is below the footer's own text-xs (12px), which is the point: it is
    // present and legible, not competing with the reading copy.
    expect(footer).toContain('text-[10px]');
  });

  it("aparece una sola vez", () => {
    const mentions = flat(footer).match(/inteligencia\s+artificial/gi) ?? [];
    expect(mentions).toHaveLength(1);
  });
});
