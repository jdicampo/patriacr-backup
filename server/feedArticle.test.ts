import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const { fetchPage } = vi.hoisted(() => ({ fetchPage: vi.fn() }));
vi.mock("./sourceIngest", () => ({ fetchPage }));

import {
  ARTICLE_TEXT_LIMIT,
  cleanArticleText,
  enrichItem,
  enrichItemsWithFullText,
  stripLeadingTitle,
} from "./feedArticle";
import type { FeedItem } from "./newsFeeds";

const item = (overrides: Partial<FeedItem> = {}): FeedItem => ({
  title: "Gobierno anuncia obra en Limon",
  summary: "Resumen corto del feed.",
  link: "https://ejemplo.cr/nota",
  publishedAt: Date.now(),
  domain: "ejemplo.cr",
  ...overrides,
});

const paragraph = (seed: string) =>
  `${seed} ${"texto de relleno suficientemente largo para pasar el filtro".repeat(1)}`;

beforeEach(() => {
  fetchPage.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cleanArticleText", () => {
  it("descarta las lineas cortas de navegacion y widgets", () => {
    const raw = ["Inicio", "Secciones", "Compartir", paragraph("Uno.")].join(
      "\n"
    );
    const cleaned = cleanArticleText(raw);
    expect(cleaned).toContain("Uno.");
    expect(cleaned).not.toContain("Secciones");
  });

  it("descarta el boilerplate de cookies y suscripciones aunque sea largo", () => {
    const raw = [
      `Aceptar cookies ${"para continuar navegando en este sitio web".repeat(2)}`,
      `Suscribase al boletin ${"y reciba nuestras noticias cada manana".repeat(2)}`,
      paragraph("El hecho principal."),
    ].join("\n");
    const cleaned = cleanArticleText(raw);
    expect(cleaned).toContain("El hecho principal.");
    expect(cleaned.toLowerCase()).not.toContain("cookies");
    expect(cleaned.toLowerCase()).not.toContain("suscribase");
  });

  it("deduplica la entradilla repetida en el bloque de resumen", () => {
    const lede = paragraph("La entradilla de la nota.");
    const cleaned = cleanArticleText([lede, lede, paragraph("Dos.")].join("\n"));
    const occurrences = cleaned.split("La entradilla de la nota.").length - 1;
    expect(occurrences).toBe(1);
  });

  it("recorta al tope por nota para no desbordar la ventana del modelo", () => {
    const huge = Array.from({ length: 400 }, (_, i) =>
      paragraph(`Parrafo ${i}.`)
    ).join("\n");
    expect(cleanArticleText(huge).length).toBeLessThanOrEqual(
      ARTICLE_TEXT_LIMIT
    );
  });

  it("conserva el orden de los parrafos del original", () => {
    const raw = [
      paragraph("Primero."),
      paragraph("Segundo."),
      paragraph("Tercero."),
    ].join("\n");
    const cleaned = cleanArticleText(raw);
    expect(cleaned.indexOf("Primero.")).toBeLessThan(
      cleaned.indexOf("Segundo.")
    );
    expect(cleaned.indexOf("Segundo.")).toBeLessThan(
      cleaned.indexOf("Tercero.")
    );
  });
});

describe("stripLeadingTitle", () => {
  const title = "Rincon de la Vieja: 48 erupciones en un mes";

  it("quita la linea de titulo con el sufijo del medio", () => {
    const lines = [`${title} | CR Hoy`, paragraph("El volcan registro.")];
    expect(stripLeadingTitle(lines, title)).toHaveLength(1);
  });

  it("quita el titulo repetido dentro de la misma linea", () => {
    const lines = [`${title} ${title}`, paragraph("El volcan registro.")];
    const result = stripLeadingTitle(lines, title);
    expect(result[0]).toContain("El volcan registro.");
  });

  it("quita el titulo repetido en lineas consecutivas", () => {
    const lines = [title, title, paragraph("El volcan registro.")];
    expect(stripLeadingTitle(lines, title)).toHaveLength(1);
  });

  it("ignora acentos y puntuacion al comparar", () => {
    const lines = [
      "Rincón de la Vieja: 48 erupciones en un mes",
      paragraph("Cuerpo."),
    ];
    expect(stripLeadingTitle(lines, title)).toHaveLength(1);
  });

  it("no toca un parrafo que solo menciona el tema del titular", () => {
    const lines = [paragraph(`El volcan ${title} y mucho mas contexto.`)];
    expect(stripLeadingTitle(lines, title)).toHaveLength(1);
  });

  it("deja la lista intacta cuando no hay titulo conocido", () => {
    const lines = [title, paragraph("Cuerpo.")];
    expect(stripLeadingTitle(lines, "")).toHaveLength(2);
  });
});

describe("enrichItem", () => {
  it("adjunta el texto completo cuando la pagina se puede leer", async () => {
    fetchPage.mockResolvedValue({
      text: [paragraph("Uno."), paragraph("Dos.")].join("\n"),
    });
    const result = await enrichItem(item());
    expect(result.fullText).toContain("Uno.");
    expect(result.fullText).toContain("Dos.");
  });

  it("se queda con el resumen del feed cuando la descarga falla", async () => {
    fetchPage.mockResolvedValue(undefined);
    const result = await enrichItem(item());
    expect(result.fullText).toBeUndefined();
    expect(result.summary).toBe("Resumen corto del feed.");
  });

  it("no empeora el material: ignora un muro de cookies mas corto que el resumen", async () => {
    fetchPage.mockResolvedValue({ text: "Inicio\nMenu\nBuscar" });
    const result = await enrichItem(
      item({ summary: "Un resumen del feed bastante mas informativo que eso." })
    );
    expect(result.fullText).toBeUndefined();
  });

  it("no revienta la corrida si la descarga lanza excepcion", async () => {
    fetchPage.mockRejectedValue(new Error("network down"));
    await expect(enrichItem(item())).resolves.toMatchObject({
      title: "Gobierno anuncia obra en Limon",
    });
  });

  it("no intenta descargar un item sin enlace", async () => {
    const result = await enrichItem(item({ link: "" }));
    expect(fetchPage).not.toHaveBeenCalled();
    expect(result.fullText).toBeUndefined();
  });
});

describe("enrichItemsWithFullText", () => {
  it("conserva el orden de entrada para que sourceIndex siga apuntando igual", async () => {
    fetchPage.mockImplementation(async (url: string) => ({
      text: paragraph(`Cuerpo de ${url}.`),
    }));
    const items = [
      item({ link: "https://a.cr/1", title: "A" }),
      item({ link: "https://b.cr/2", title: "B" }),
      item({ link: "https://c.cr/3", title: "C" }),
    ];
    const result = await enrichItemsWithFullText(items);
    expect(result.map(r => r.title)).toEqual(["A", "B", "C"]);
    expect(result[1].fullText).toContain("https://b.cr/2");
  });

  it("solo lee los primeros N items segun el limite", async () => {
    fetchPage.mockResolvedValue({ text: paragraph("Cuerpo.") });
    const items = Array.from({ length: 8 }, (_, i) =>
      item({ link: `https://x.cr/${i}` })
    );
    const result = await enrichItemsWithFullText(items, 3);
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(result).toHaveLength(8);
    expect(result[7].fullText).toBeUndefined();
  });

  it("devuelve la lista intacta cuando el limite es cero", async () => {
    const items = [item()];
    const result = await enrichItemsWithFullText(items, 0);
    expect(fetchPage).not.toHaveBeenCalled();
    expect(result).toHaveLength(1);
  });
});
