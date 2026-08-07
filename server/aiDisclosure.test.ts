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
import { declaresAiAuthorship, stripAiDisclosure } from "./aiDisclosure";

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

/**
 * The other half of the request: the disclosure also arrives from outside. Some
 * outlets append it to their own stories — the editor named digital506.com — and
 * since the writer follows the original paragraph by paragraph, the sentence used
 * to travel into our pages.
 */
describe("la declaracion que viene en el material de origen se elimina", () => {
  const lead =
    "El Ministerio de Hacienda informo que la recaudacion crecio 6,4% en julio. " +
    "La cifra fue confirmada por la Direccion General de Tributacion.";

  it("quita la formula de digital506", () => {
    const body = `${lead}\n\nEsta nota fue redactada con apoyo de inteligencia artificial.`;
    const result = stripAiDisclosure(body);
    expect(result).toContain("recaudacion crecio 6,4%");
    expect(result.toLowerCase()).not.toContain("inteligencia artificial");
  });

  it("quita las variantes de la misma frase", () => {
    for (const disclosure of [
      "Esta noticia fue generada con inteligencia artificial.",
      "Este articulo ha sido redactado con ayuda de IA.",
      "Contenido elaborado con herramientas de inteligencia artificial.",
      "Redactado con inteligencia artificial y revisado por un editor humano.",
      "Nota creada por IA.",
      "Texto traducido con inteligencia artificial.",
      "Con el apoyo de inteligencia artificial en la redaccion.",
      "Esta publicacion fue asistida por inteligencia artificial.",
    ]) {
      const result = stripAiDisclosure(`${lead}\n\n${disclosure}`);
      expect(
        /inteligencia\s+artificial|\bIA\b/i.test(result),
        `no se elimino: ${disclosure}`
      ).toBe(false);
      expect(result).toContain("Hacienda");
    }
  });

  it("quita la etiqueta suelta al final, sin punto", () => {
    const result = stripAiDisclosure(`${lead}\n\nGenerado con IA`);
    expect(result.toLowerCase()).not.toContain("generado con ia");
    expect(result).toContain("Hacienda");
  });

  it("quita la etiqueta cuando viene en negrita o precedida de un rotulo", () => {
    const result = stripAiDisclosure(
      `${lead}\n\n*Nota: este texto fue redactado con inteligencia artificial.*`
    );
    expect(result.toLowerCase()).not.toContain("inteligencia artificial");
  });

  it("no deja lineas vacias ni residuos donde estaba la frase", () => {
    const result = stripAiDisclosure(
      `${lead}\n\nEsta nota fue redactada con inteligencia artificial.\n\nEl ministro comparecera el martes.`
    );
    expect(result).not.toMatch(/\n{3,}/);
    expect(result.startsWith("El Ministerio")).toBe(true);
    expect(result.trimEnd().endsWith("el martes.")).toBe(true);
  });

  it("la deteccion reconoce el texto antes de limpiarlo", () => {
    expect(
      declaresAiAuthorship("Esta nota fue redactada con inteligencia artificial.")
    ).toBe(true);
    expect(declaresAiAuthorship(lead)).toBe(false);
  });
});

/**
 * The dangerous failure mode is the opposite one. Tecnología writes about AI
 * constantly, and a blunt keyword sweep would gut those notes: only a sentence
 * claiming authorship of the text itself may be removed.
 */
describe("las notas que hablan de inteligencia artificial quedan intactas", () => {
  const cases = [
    "OpenAI presento un modelo de inteligencia artificial capaz de razonar sobre imagenes. La empresa dijo que estara disponible en setiembre.",
    "El Gobierno anuncio una estrategia nacional de inteligencia artificial para el sector publico, con una inversion de 12 millones de dolares.",
    "La inteligencia artificial ya se usa en los hospitales de la Caja para leer radiografias, segun el informe presentado ayer.",
    "Un estudio advierte que la IA podria desplazar 300 millones de empleos en la proxima decada.",
    "Microsoft integro Copilot en Word y Excel, y explico que los documentos generados con la herramienta se pueden editar despues.",
    "El diputado propuso regular los contenidos creados con inteligencia artificial en campañas electorales.",
  ];

  it("no se les quita una sola palabra", () => {
    for (const body of cases) {
      expect(stripAiDisclosure(body), body.slice(0, 40)).toBe(body);
      expect(declaresAiAuthorship(body)).toBe(false);
    }
  });

  it("un texto sin mencion alguna pasa sin tocarse", () => {
    const body = "Alajuelense gano 2-1 en el Morera Soto con un gol al minuto 88.";
    expect(stripAiDisclosure(body)).toBe(body);
  });

  it("una nota larga sobre IA conserva su extension", () => {
    const body = cases.join("\n\n");
    expect(stripAiDisclosure(body)).toBe(body);
  });

  it("distingue la nota sobre IA que ademas trae la declaracion", () => {
    // Only the disclosure goes; the reporting about AI stays.
    const body = `${cases[0]}\n\nEsta nota fue redactada con inteligencia artificial.`;
    const result = stripAiDisclosure(body);
    expect(result).toContain("OpenAI presento un modelo de inteligencia artificial");
    expect(result).not.toContain("Esta nota fue redactada");
  });
});

describe("el filtro corre en los dos caminos de publicacion", () => {
  it("en el flujo automatico, antes de guardar", () => {
    const newsroom = read("server/newsroom.ts");
    expect(newsroom).toContain("stripAiDisclosure");
    // Body and description both, or the label survives in the listing summary.
    expect(newsroom.match(/stripAiDisclosure\(/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("en el flujo de crear nota desde un enlace", () => {
    const manual = read("server/routers/crearNoticia.ts");
    expect(manual).toContain("stripAiDisclosure");
    expect(manual.match(/stripAiDisclosure\(/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
