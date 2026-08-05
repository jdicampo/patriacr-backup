/**
 * Guards against the defect that put an unfinished story on the front page: the
 * material handed to the writer was cut mid-word by a hard `.slice()`, and the
 * writer, now instructed to follow the source to the end, copied the cut.
 */
import { describe, expect, it } from "vitest";
import { ARTICLE_TEXT_LIMIT, trimAtBoundary } from "./feedArticle";
import { bodyLooksTruncated, sanitizeBody } from "./newsroom";

describe("trimAtBoundary", () => {
  it("devuelve el texto intacto cuando cabe en el limite", () => {
    expect(trimAtBoundary("Texto corto.", 100)).toBe("Texto corto.");
  });

  it("nunca corta a media palabra", () => {
    const text = "El tesorero aseguro que Hacienda no brindo autorizacion alguna.";
    const cut = trimAtBoundary(text, 40);
    expect(cut.endsWith("aut")).toBe(false);
    expect(text.startsWith(cut)).toBe(true);
    // The next character in the source must be a space, i.e. we stopped between
    // words and not inside one.
    expect(text[cut.length]).toBe(" ");
  });

  it("prefiere cortar en frontera de parrafo", () => {
    const p1 = "Primer parrafo con suficiente longitud para el presupuesto.";
    const p2 = "Segundo parrafo que ya no cabe entero en el limite dado.";
    const cut = trimAtBoundary(`${p1}\n\n${p2}`, p1.length + 20);
    expect(cut).toBe(p1);
  });

  it("cae a frontera de oracion cuando no hay parrafo utilizable", () => {
    const text =
      "Primera oracion completa del texto. Segunda oracion que se sale del limite.";
    const cut = trimAtBoundary(text, 50);
    expect(cut).toBe("Primera oracion completa del texto.");
  });

  it("conserva al menos el 60 por ciento del presupuesto", () => {
    // An early paragraph break must not throw away most of the article.
    const text = `Corto.\n\n${"palabra ".repeat(200)}`;
    const cut = trimAtBoundary(text, 1000);
    expect(cut.length).toBeGreaterThanOrEqual(600);
  });

  it("el tope por nota es mas amplio que el original de 6000", () => {
    expect(ARTICLE_TEXT_LIMIT).toBeGreaterThan(6000);
  });
});

describe("bodyLooksTruncated", () => {
  it("detecta el caso real que se publico cortado", () => {
    expect(
      bodyLooksTruncated(
        "Por otra parte, el tesorero tambien aseguro que Hacienda no brindo aut"
      )
    ).toBe(true);
  });

  it("acepta un cuerpo que cierra con punto", () => {
    expect(
      bodyLooksTruncated("La Sala ordeno retirar del mercado los insecticidas.")
    ).toBe(false);
  });

  it("acepta cierres con signos de interrogacion o exclamacion", () => {
    expect(bodyLooksTruncated("¿Quien responde por el faltante?")).toBe(false);
    expect(bodyLooksTruncated("El plazo vencio!")).toBe(false);
  });

  it("acepta un cierre con cita entre comillas", () => {
    expect(
      bodyLooksTruncated('El magistrado respondio: "no he sabido de eso."')
    ).toBe(false);
  });

  it("acepta un cierre con enfasis markdown", () => {
    expect(bodyLooksTruncated("El informe fue **contundente.**")).toBe(false);
  });

  it("trata un cuerpo vacio como truncado", () => {
    expect(bodyLooksTruncated("")).toBe(true);
    expect(bodyLooksTruncated("   \n  ")).toBe(true);
  });

  it("detecta un cierre sin puntuacion final", () => {
    expect(
      bodyLooksTruncated("El ministro comparecio ante los diputados el lunes")
    ).toBe(true);
  });

  it("no se confunde con una abreviatura al final", () => {
    expect(bodyLooksTruncated("La medida aplica en EE. UU.")).toBe(false);
  });
});

describe("sanitizeBody y los creditos de foto del original", () => {
  it("quita el pie de foto entre parentesis", () => {
    const body =
      "El magistrado hablo en la Sala Constitucional. (Foto: Kattia Alvarado)";
    const clean = sanitizeBody(body);
    expect(clean).not.toContain("Kattia Alvarado");
    expect(clean).toContain("Sala Constitucional");
  });

  it("quita el credito entre corchetes", () => {
    expect(sanitizeBody("Texto de la nota. [Imagen: Archivo]")).not.toContain(
      "Archivo"
    );
  });

  it("quita la linea que abre con Foto:", () => {
    const clean = sanitizeBody("Cuerpo de la nota.\nFoto: Cortesia del OIJ");
    expect(clean).not.toContain("Cortesia");
    expect(clean).toContain("Cuerpo de la nota.");
  });

  it("no toca un parentesis legitimo del texto", () => {
    const body = "El proyecto se financia con fondos del BID (200 millones).";
    expect(sanitizeBody(body)).toContain("(200 millones)");
  });

  it("deja el cuerpo sin espacios sobrantes tras quitar el credito", () => {
    const clean = sanitizeBody("Cierre de la nota. (Foto: Archivo)");
    expect(clean).toBe("Cierre de la nota.");
  });
});
