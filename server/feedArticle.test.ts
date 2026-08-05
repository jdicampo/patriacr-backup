import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const { fetchPage } = vi.hoisted(() => ({ fetchPage: vi.fn() }));
vi.mock("./sourceIngest", () => ({ fetchPage }));

import {
  ARTICLE_TEXT_LIMIT,
  cleanArticleText,
  dropRelatedRail,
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
  `${seed} texto de relleno suficientemente largo para pasar el filtro.`;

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
});

describe("dropRelatedRail", () => {
  /** Six header-ish lines so the rail logic operates past MIN_ARTICLE_LINES. */
  const header = Array.from({ length: 6 }, (_, i) => paragraph(`Contexto ${i}.`));

  it("descarta los titulares de otras notas al final del texto", () => {
    const lines = [
      ...header,
      paragraph("Ultimo parrafo real del articulo."),
      "Hallan restos de estilista desaparecida hace mas de un ano",
      "(Fotos) Asi quedara el parque central de San Jose",
      "Precios de la gasolina bajaran a partir de este jueves",
    ];
    const kept = dropRelatedRail(lines);
    expect(kept[kept.length - 1]).toContain("Ultimo parrafo real");
  });

  it("corta desde el marcador explicito del carril", () => {
    const lines = [
      ...header,
      paragraph("Cierre del articulo."),
      "Noticias relacionadas",
      "Otro titular cualquiera del sitio",
      "Un tercer titular del sitio",
    ];
    expect(dropRelatedRail(lines)).toHaveLength(header.length + 1);
  });

  it("camina hacia atras sobre los titulares que preceden al bloque de opinion", () => {
    const lines = [
      ...header,
      paragraph("Cierre del articulo."),
      "Detienen a dos por narcomenudeo en Guapiles",
      "Motociclista muere al chocar contra carro",
      "OPINION Cumplir anos no es lo mismo que envejecer",
    ];
    const kept = dropRelatedRail(lines);
    expect(kept[kept.length - 1]).toContain("Cierre del articulo");
  });

  it("reconoce como titular la linea que termina en abreviatura", () => {
    const lines = [
      ...header,
      paragraph("Cierre del articulo."),
      "Heredera de Pecho de Rata se reunio con exfiscal de EE. UU.",
      "Otro titular del carril",
      "Un tercer titular del carril",
    ];
    const kept = dropRelatedRail(lines);
    expect(kept[kept.length - 1]).toContain("Cierre del articulo");
  });

  it("no se come los subtitulos internos del articulo", () => {
    // crhoy writes unpunctuated section subheadings inside the body; they sit
    // between long paragraphs and must survive.
    const lines = [
      ...header,
      "Arreglo de pago: siete millones el primer tracto",
      paragraph("El primer tracto obliga a pagar en siete dias."),
      paragraph("Ese desembolso representa el primer pago del plan."),
      paragraph("La orden judicial quedo incorporada a la sentencia."),
    ];
    expect(dropRelatedRail(lines)).toHaveLength(lines.length);
  });

  it("deja intacto un articulo sin carril", () => {
    const lines = [...header, paragraph("Cierre limpio del articulo.")];
    expect(dropRelatedRail(lines)).toHaveLength(lines.length);
  });

  it("nunca vacia el articulo cuando el marcador aparece al inicio", () => {
    const lines = [
      "Lo mas leido",
      paragraph("Primer parrafo del articulo."),
      paragraph("Segundo parrafo del articulo."),
    ];
    expect(dropRelatedRail(lines).length).toBeGreaterThan(0);
  });

  it("descarta el carril de pares titular + entradilla", () => {
    // semanariouniversidad renders each related story as a title without a final
    // period followed by a one-sentence summary with one.
    const lines = [
      ...header,
      paragraph("Cierre real del articulo."),
      "Hacienda resolvio inversiones irregulares del INA",
      paragraph("El ministerio intento trasladar al coordinador legal."),
      "Captura del Diablo fue un operativo exitoso",
      paragraph("Director interino del OIJ aseguro que las fuerzas policiales."),
      "Salarios de empleados publicos siguen en picada",
      paragraph("Los trabajadores mas afectados son los de alta calificacion."),
    ];
    const kept = dropRelatedRail(lines);
    expect(kept[kept.length - 1]).toContain("Cierre real del articulo");
  });

  it("descarta el mobiliario final antes de evaluar la forma del carril", () => {
    const lines = [
      ...header,
      paragraph("Cierre real del articulo."),
      "Primer titular del carril del sitio",
      paragraph("Entradilla del primer titular del carril."),
      "Segundo titular del carril del sitio",
      paragraph("Entradilla del segundo titular del carril."),
      "Tercer titular del carril del sitio",
      paragraph("Entradilla del tercer titular del carril."),
      "Campus Rodrigo Facio de la Universidad de Costa Rica en San Pedro",
      "Email Suscripciones: correo protegido del medio",
      "©2025 Semanario Universidad. Derechos reservados.",
    ];
    const kept = dropRelatedRail(lines);
    expect(kept[kept.length - 1]).toContain("Cierre real del articulo");
  });

  it("no corta cuando la alternancia no llega al final del texto", () => {
    // A subheading followed by prose in the middle of the body must not be read
    // as a rail, because real paragraphs continue afterwards.
    const lines = [
      ...header,
      "Primer subtitulo interno de la nota",
      paragraph("Parrafo que desarrolla el primer subtitulo."),
      "Segundo subtitulo interno de la nota",
      paragraph("Parrafo que desarrolla el segundo subtitulo."),
      "Tercer subtitulo interno de la nota",
      paragraph("Parrafo que desarrolla el tercer subtitulo."),
      paragraph("Cierre del articulo despues de los subtitulos."),
      paragraph("Y un parrafo adicional de cierre."),
    ];
    expect(dropRelatedRail(lines)).toHaveLength(lines.length);
  });
});

describe("stripLeadingTitle (casos adicionales)", () => {
  const title = "Rincon de la Vieja: 48 erupciones en un mes";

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
