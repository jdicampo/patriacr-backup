/**
 * Covers the two guards that stop a photo caption from becoming a note.
 *
 * Note 230 went out headlined "Imagen: componentes de Nvidia en una feria
 * tecnologica (contexto)" with a 603-character body that was the caption itself,
 * "(Foto de Thomas SAMSON / AFP via Getty Images)" included. The source was
 * paywalled, so the caption was the only readable text on the page — a case that
 * recurs on any metered outlet, hence a permanent check rather than a one-off fix.
 */
import { describe, expect, it } from "vitest";

import { MIN_USABLE_ARTICLE_CHARS, hasUsableMaterial } from "./feedArticle";
import { isCaptionLikeTitle } from "./newsroom";

describe("titulares que en realidad son pies de foto", () => {
  it("rechaza el titular exacto que se publico en la nota 230", () => {
    expect(
      isCaptionLikeTitle(
        "Imagen: componentes de Nvidia en una feria tecnologica (contexto)"
      )
    ).toBe(true);
  });

  it("rechaza los encabezados de metadato de imagen", () => {
    expect(isCaptionLikeTitle("Foto: el presidente durante el acto")).toBe(true);
    expect(isCaptionLikeTitle("Video: el momento del choque")).toBe(true);
    expect(isCaptionLikeTitle("Captura: la conversacion filtrada")).toBe(true);
    expect(isCaptionLikeTitle("Archivo - la sesion de 2024")).toBe(true);
  });

  it("rechaza los creditos de agencia dentro del texto", () => {
    expect(
      isCaptionLikeTitle("Nvidia libera cuFile (Foto de Thomas SAMSON / AFP)")
    ).toBe(true);
    expect(isCaptionLikeTitle("La sesion de ayer / Getty Images")).toBe(true);
  });

  it("rechaza las marcas de imagen ilustrativa al final", () => {
    expect(isCaptionLikeTitle("Una feria tecnologica (ilustrativa)")).toBe(true);
    expect(isCaptionLikeTitle("Sala de servidores (referencia)")).toBe(true);
  });

  it("no rechaza titulares legitimos que mencionan imagenes o videos", () => {
    // The word alone must not disqualify a headline: real stories are built on
    // footage, and over-blocking would silence them.
    expect(
      isCaptionLikeTitle("Imágenes muestran un dron persiguiendo a un vendedor")
    ).toBe(false);
    expect(
      isCaptionLikeTitle("Un video revela la maniobra del conductor")
    ).toBe(false);
    expect(
      isCaptionLikeTitle("Magistrado Castillo: “La Sala no puede dar un golpe”")
    ).toBe(false);
    expect(isCaptionLikeTitle("")).toBe(false);
  });
});

describe("material insuficiente para redactar", () => {
  const item = (fullText?: string) => ({
    title: "t",
    link: "https://example.com/a",
    domain: "example.com",
    publishedAt: Date.now(),
    summary: "resumen",
    ...(fullText === undefined ? {} : { fullText }),
  });

  it("descarta el material del largo de un pie de foto", () => {
    // 603 characters was the real body of note 230.
    expect(hasUsableMaterial(item("x".repeat(603)))).toBe(false);
  });

  it("acepta el material que llega al minimo", () => {
    expect(hasUsableMaterial(item("x".repeat(MIN_USABLE_ARTICLE_CHARS)))).toBe(
      true
    );
  });

  it("no cuenta el resumen del feed como material propio", () => {
    // A teaser is not an article, so an item with only a summary has no full text
    // and must not pass the material check on its own.
    expect(hasUsableMaterial(item(undefined))).toBe(false);
  });

  it("no se deja enganar por espacios en blanco", () => {
    expect(hasUsableMaterial(item("   \n\n   "))).toBe(false);
  });
});
