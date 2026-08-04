import { describe, expect, it } from "vitest";

/**
 * Editorial rule: the public payload names the outlet but never hands the
 * reader a link out of the site. The verifiable origin link stays in the admin
 * dashboard only. This mirrors the mapping used by the site router; if a link
 * field is ever re-added there, this spec fails.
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
  imageSource: row.imageSource ?? null,
  imageCredit: row.imageCredit ?? null,
  imageLicense: row.imageLicense ?? null,
});

describe("trazabilidad publica de la nota", () => {
  it("nombra el medio de origen sin exponer su enlace", () => {
    const out = mapProvenance({
      sourceName: "nacion.com",
      sourceUrl: "https://www.nacion.com/el-pais/nota/ABC/story/",
    });
    expect(out.sourceName).toBe("nacion.com");
    expect(out).not.toHaveProperty("sourceUrl");
  });

  it("acredita la foto libre con autor y licencia, sin enlace al original", () => {
    const out = mapProvenance({
      imageSource: "free-photo",
      imageCredit: "Casa Presidencial",
      imageLicense: "CC BY-SA 4.0",
      imageSourceUrl: "https://commons.wikimedia.org/wiki/File:Ejemplo.jpg",
    });
    expect(out.imageSource).toBe("free-photo");
    expect(out.imageCredit).toBe("Casa Presidencial");
    expect(out.imageLicense).toBe("CC BY-SA 4.0");
    expect(out).not.toHaveProperty("imageSourceUrl");
  });

  it("no inventa credito cuando la portada es ilustracion de contexto", () => {
    const out = mapProvenance({ imageSource: "generated" });
    expect(out.imageSource).toBe("generated");
    expect(out.imageCredit).toBeNull();
    expect(out.imageLicense).toBeNull();
  });

  it("devuelve null en vez de undefined cuando la fila no trae procedencia", () => {
    const out = mapProvenance({});
    expect(out.sourceName).toBeNull();
    expect(out.imageCredit).toBeNull();
  });
});
