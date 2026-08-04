import { describe, expect, it } from "vitest";
import {
  cleanFeedText,
  DEFAULT_FRESHNESS_HOURS,
  dedupeItems,
  FEED_SOURCES,
  filterFresh,
  isBestSection,
  matchesSection,
  parseFeed,
  sectionScore,
  sectionsWithoutFeeds,
  sourcesForSection,
  type FeedItem,
} from "./newsFeeds";
import {
  FRESHNESS_MAX_HOURS,
  FRESHNESS_MIN_HOURS,
  parseFreshnessHours,
  SECTION_KEYS,
} from "../shared/sections";
import { isTrustedSource } from "../shared/trustedSources";

const hoursAgo = (hours: number) => Date.now() - hours * 3_600_000;

const item = (over: Partial<FeedItem> = {}): FeedItem => ({
  title: "Titular de prueba",
  summary: "Resumen de prueba",
  link: "https://example.com/nota",
  publishedAt: hoursAgo(1),
  domain: "nacion.com",
  ...over,
});

describe("registro de fuentes", () => {
  it("cubre todas las secciones con al menos un feed", () => {
    expect(sectionsWithoutFeeds()).toEqual([]);
  });

  it("solo usa dominios de la lista blanca de fuentes confiables", () => {
    const untrusted = FEED_SOURCES.filter(
      source => !isTrustedSource(source.domain)
    ).map(source => source.domain);
    expect(untrusted).toEqual([]);
  });

  it("declara solo secciones validas", () => {
    for (const source of FEED_SOURCES) {
      expect(source.sections.length).toBeGreaterThan(0);
      for (const section of source.sections) {
        expect(SECTION_KEYS).toContain(section);
      }
    }
  });

  it("apunta cada seccion a sus feeds", () => {
    expect(sourcesForSection("deportes").length).toBeGreaterThan(0);
    expect(sourcesForSection("entretenimiento").length).toBeGreaterThan(0);
  });
});

describe("cleanFeedText", () => {
  it("quita CDATA, etiquetas HTML y entidades", () => {
    expect(
      cleanFeedText("<![CDATA[<p>Caf&eacute;  &amp; pan</p>]]>")
    ).not.toContain("<p>");
    expect(cleanFeedText("<b>Hola</b>   mundo")).toBe("Hola mundo");
    expect(cleanFeedText("uno &amp; dos")).toBe("uno & dos");
    expect(cleanFeedText("&quot;cita&quot;")).toBe('"cita"');
  });

  it("tolera entradas vacias", () => {
    expect(cleanFeedText("")).toBe("");
  });
});

describe("parseFeed", () => {
  it("lee items de RSS 2.0", () => {
    const xml = `<rss><channel>
      <item>
        <title>Asamblea aprueba presupuesto</title>
        <description>El plenario voto en segundo debate.</description>
        <link>https://www.nacion.com/nota-1</link>
        <pubDate>Mon, 04 Aug 2026 12:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;
    const items = parseFeed(xml, "nacion.com");
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("Asamblea aprueba presupuesto");
    expect(items[0].domain).toBe("nacion.com");
    expect(items[0].link).toBe("https://www.nacion.com/nota-1");
    expect(items[0].publishedAt).toBe(
      Date.parse("Mon, 04 Aug 2026 12:00:00 GMT")
    );
  });

  it("lee entradas de Atom incluyendo el enlace por atributo", () => {
    const xml = `<feed>
      <entry>
        <title>Nueva politica de datos</title>
        <summary>Resumen del anuncio.</summary>
        <link rel="alternate" href="https://www.theverge.com/nota-2"/>
        <updated>2026-08-04T10:30:00Z</updated>
      </entry>
    </feed>`;
    const items = parseFeed(xml, "theverge.com");
    expect(items).toHaveLength(1);
    expect(items[0].link).toBe("https://www.theverge.com/nota-2");
  });

  it("descarta items sin fecha legible, porque no se puede probar su frescura", () => {
    const xml = `<rss><channel>
      <item><title>Sin fecha</title><link>https://x.com/a</link></item>
      <item><title>Fecha basura</title><pubDate>ayer</pubDate></item>
    </channel></rss>`;
    expect(parseFeed(xml, "nacion.com")).toEqual([]);
  });

  it("descarta items sin titulo", () => {
    const xml = `<rss><channel>
      <item><description>solo resumen</description><pubDate>Mon, 04 Aug 2026 12:00:00 GMT</pubDate></item>
    </channel></rss>`;
    expect(parseFeed(xml, "nacion.com")).toEqual([]);
  });

  it("devuelve vacio ante XML sin items", () => {
    expect(parseFeed("<rss><channel></channel></rss>", "nacion.com")).toEqual([]);
  });
});

describe("filterFresh", () => {
  it("conserva lo publicado dentro de la ventana", () => {
    const fresh = item({ publishedAt: hoursAgo(3) });
    expect(filterFresh([fresh], 24)).toEqual([fresh]);
  });

  it("descarta lo publicado antes de la ventana", () => {
    const stale = item({ publishedAt: hoursAgo(48) });
    expect(filterFresh([stale], 24)).toEqual([]);
  });

  it("descarta noticias del ano pasado, el sintoma que reporto el usuario", () => {
    const old = item({ publishedAt: hoursAgo(24 * 300) });
    expect(filterFresh([old], DEFAULT_FRESHNESS_HOURS)).toEqual([]);
  });

  it("respeta ventanas mas estrechas", () => {
    const item6h = item({ publishedAt: hoursAgo(6) });
    expect(filterFresh([item6h], 12)).toHaveLength(1);
    expect(filterFresh([item6h], 2)).toHaveLength(0);
  });

  it("rechaza fechas futuras fuera de la tolerancia de reloj", () => {
    const future = item({ publishedAt: Date.now() + 5 * 3_600_000 });
    expect(filterFresh([future], 24)).toEqual([]);
  });

  it("tolera un desfase de reloj de pocos minutos", () => {
    const skewed = item({ publishedAt: Date.now() + 5 * 60_000 });
    expect(filterFresh([skewed], 24)).toHaveLength(1);
  });
});

describe("dedupeItems", () => {
  it("elimina titulares repetidos entre medios", () => {
    const a = item({ title: "Sismo de 5.2 sacude Guanacaste" });
    const b = item({
      title: "Sismo de 5.2 sacude Guanacaste!",
      domain: "delfino.cr",
    });
    expect(dedupeItems([a, b])).toHaveLength(1);
  });

  it("conserva titulares distintos", () => {
    const a = item({ title: "Primer hecho" });
    const b = item({ title: "Segundo hecho" });
    expect(dedupeItems([a, b])).toHaveLength(2);
  });
});

describe("clasificacion tematica", () => {
  it("asigna un hecho policial a Sucesos y no a Negocios", () => {
    const crime = item({
      title: "OIJ detiene a sospechoso de homicidio en Limon",
      summary: "La Fiscalia pidio prision preventiva.",
    });
    expect(matchesSection(crime, "sucesos")).toBe(true);
    expect(isBestSection(crime, "sucesos")).toBe(true);
    expect(isBestSection(crime, "negocios")).toBe(false);
  });

  it("pondera el titular por encima del resumen", () => {
    const inTitle = item({ title: "Gol de Saprissa en el clasico", summary: "" });
    const inSummary = item({ title: "Nota general", summary: "hubo un gol" });
    expect(sectionScore(inTitle, "deportes")).toBeGreaterThan(
      sectionScore(inSummary, "deportes")
    );
  });

  it("no le adjudica a Negocios un partido que solo menciona mercado", () => {
    const match = item({
      title: "Saprissa gana y lidera el torneo",
      summary: "El club evalua el mercado de fichajes.",
    });
    expect(isBestSection(match, "deportes")).toBe(true);
    expect(isBestSection(match, "negocios")).toBe(false);
  });

  it("acepta en Nacionales cualquier material de sus feeds", () => {
    expect(matchesSection(item({ title: "Cualquier cosa" }), "nacionales")).toBe(
      true
    );
  });

  it("no adjudica una seccion cuando ninguna palabra clave coincide", () => {
    const vague = item({ title: "Aviso", summary: "Sin tema definido" });
    expect(isBestSection(vague, "deportes")).toBe(false);
  });
});

describe("parseFreshnessHours", () => {
  it("usa el valor por defecto ante entradas vacias o invalidas", () => {
    expect(parseFreshnessHours("")).toBe(DEFAULT_FRESHNESS_HOURS);
    expect(parseFreshnessHours(null)).toBe(DEFAULT_FRESHNESS_HOURS);
    expect(parseFreshnessHours(undefined)).toBe(DEFAULT_FRESHNESS_HOURS);
    expect(parseFreshnessHours("abc")).toBe(DEFAULT_FRESHNESS_HOURS);
    expect(parseFreshnessHours("0")).toBe(DEFAULT_FRESHNESS_HOURS);
  });

  it("acota el valor al rango permitido", () => {
    expect(parseFreshnessHours("1")).toBe(FRESHNESS_MIN_HOURS);
    expect(parseFreshnessHours("500")).toBe(FRESHNESS_MAX_HOURS);
    expect(parseFreshnessHours("12")).toBe(12);
  });
});
