import { describe, expect, it } from "vitest";
import {
  isCostaRicanOutlet,
  isAiFocusedTechnologySource,
  matchesSection,
  rankTechnologyItems,
  sectionScore,
  selectForSection,
  sourcesForSection,
  type FeedItem,
} from "./newsFeeds";

const item = (title: string, domain = "crhoy.com"): FeedItem => ({
  title,
  link: `https://${domain}/nota`,
  summary: "",
  domain,
  publishedAt: Date.now(),
  sourceName: domain,
});

describe("emparejamiento por palabra completa", () => {
  it("no confunde 'ia' dentro de otras palabras con tecnologia", () => {
    // El bug original: "ia " coincidia dentro de Austria, rabia y Liberia.
    expect(matchesSection(item("Austria registra un record de temperatura"), "tecnologia")).toBe(false);
    expect(matchesSection(item("Rabia paralitica bovina mata tres reses"), "tecnologia")).toBe(false);
    expect(matchesSection(item("Hospital de Liberia recibe reconocimiento"), "tecnologia")).toBe(false);
  });

  it("sigue reconociendo tecnologia real", () => {
    expect(matchesSection(item("Nueva vulnerabilidad de ciberseguridad afecta a miles"), "tecnologia")).toBe(true);
  });
});

describe("palabras clave en ingles", () => {
  it("clasifica titulares de negocios en ingles", () => {
    const titles = [
      "Stocks Rally as Investors Grow Hopeful",
      "U.S. Trade Deficit Dips in June",
      "McDonald's U.S. Sales Slow as Diners Spend More Cautiously",
      "Why Wall Street Is Feeling So Bullish",
    ];
    for (const t of titles) {
      expect(sectionScore(item(t, "nytimes.com"), "negocios")).toBeGreaterThan(0);
    }
  });
});

describe("prioridad de inteligencia artificial en Tecnología", () => {
  it("incluye los proveedores oficiales solicitados entre las fuentes prioritarias", () => {
    const domains = sourcesForSection("tecnologia", "priority").map(source => source.domain);
    expect(domains).toEqual(expect.arrayContaining([
      "openai.com",
      "anthropic.com",
      "aws.amazon.com",
      "openrouter.ai",
      "microsoft.com",
    ]));
  });

  it("prioriza una noticia reciente de un proveedor oficial de IA", () => {
    const official = item("OpenAI presenta un nuevo modelo de inteligencia artificial", "openai.com");
    const general = item("Nuevo teléfono llega al mercado", "pcmag.com");
    expect(isAiFocusedTechnologySource(official)).toBe(true);
    expect(rankTechnologyItems(official, general)).toBeLessThan(0);
  });
});

describe("nacionales como seccion pais", () => {
  it("reclama notas de medios ticos aunque otra seccion puntue mas", () => {
    const nota = item("Gobierno presenta querella contra magistrados", "digital506.com");
    expect(isCostaRicanOutlet(nota)).toBe(true);
    expect(selectForSection([nota], "nacionales")).toHaveLength(1);
  });

  it("no reclama notas de medios extranjeros sin senal nacional", () => {
    const foreign = item("Sony Music Promotes Stephanie Yu", "billboard.com");
    expect(isCostaRicanOutlet(foreign)).toBe(false);
    expect(selectForSection([foreign], "nacionales")).toHaveLength(0);
  });
});
