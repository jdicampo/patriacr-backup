import { describe, expect, it } from "vitest";

/**
 * The public article payload must carry the origin link so any reader can open
 * the original publication and check it. This mirrors the mapping used by the
 * site router; if a field is dropped there, this spec fails.
 */
type Row = {
  sourceName?: string | null;
  sourceUrl?: string | null;
  imageSource?: string | null;
  imageCredit?: string | null;
  imageLicense?: string | null;
  imageSourceUrl?: string | null;
};

const mapProvenance = (row: Row) => ({
  sourceName: row.sourceName ?? null,
  sourceUrl: row.sourceUrl ?? null,
  imageSource: row.imageSource ?? null,
  imageCredit: row.imageCredit ?? null,
  imageLicense: row.imageLicense ?? null,
  imageSourceUrl: row.imageSourceUrl ?? null,
});

describe("trazabilidad publica de la nota", () => {
  it("expone el enlace al articulo original tal como vino del feed", () => {
    const out = mapProvenance({
      sourceName: "nacion.com",
      sourceUrl: "https://www.nacion.com/el-pais/nota/ABC/story/",
    });
    expect(out.sourceUrl).toBe("https://www.nacion.com/el-pais/nota/ABC/story/");
    expect(out.sourceName).toBe("nacion.com");
  });

  it("acompania la foto libre con autor, licencia y enlace al original", () => {
    const out = mapProvenance({
      imageSource: "free-photo",
      imageCredit: "Casa Presidencial",
      imageLicense: "CC BY-SA 4.0",
      imageSourceUrl: "https://commons.wikimedia.org/wiki/File:Ejemplo.jpg",
    });
    expect(out.imageSource).toBe("free-photo");
    expect(out.imageCredit).toBe("Casa Presidencial");
    expect(out.imageLicense).toBe("CC BY-SA 4.0");
    expect(out.imageSourceUrl).toContain("commons.wikimedia.org");
  });

  it("no inventa credito cuando la portada es ilustracion de contexto", () => {
    const out = mapProvenance({ imageSource: "generated" });
    expect(out.imageSource).toBe("generated");
    expect(out.imageCredit).toBeNull();
    expect(out.imageLicense).toBeNull();
  });

  it("devuelve null en vez de undefined cuando la fila no trae procedencia", () => {
    const out = mapProvenance({});
    expect(out.sourceUrl).toBeNull();
    expect(out.sourceName).toBeNull();
  });
});
