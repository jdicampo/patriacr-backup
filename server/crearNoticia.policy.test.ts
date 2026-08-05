/**
 * Guards the two rules that make the `/crearnoticia` desk safe:
 *
 *   1. Source evidence (screenshot, video) is read for facts and then dropped.
 *      It must never end up in `imageUrl` or `videoUrl`.
 *   2. A publishable cover that looks like a screen capture is rejected.
 *
 * The tests read the router source rather than executing the LLM-backed
 * procedures, because the invariants are structural: what matters is that the
 * publish path never reads the evidence fields, and that the capture check is
 * wired into both the upload step and the publish step.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  looksLikeScreenshotName,
  REJECT_THRESHOLD,
} from "./screenshotDetector";
import { isMetaUrl, domainOf, htmlToText } from "./sourceIngest";

const routerSource = readFileSync(
  join(__dirname, "routers", "crearNoticia.ts"),
  "utf8"
);

const pageSource = readFileSync(
  join(__dirname, "..", "client", "src", "pages", "admin", "CreateNews.tsx"),
  "utf8"
);

describe("politica de medios en el escritorio /crearnoticia", () => {
  it("la subida distingue material de fuente de material a publicar", () => {
    for (const purpose of [
      "fuente-imagen",
      "fuente-video",
      "publicar-imagen",
      "publicar-video",
    ]) {
      expect(routerSource).toContain(`"${purpose}"`);
    }
  });

  it("solo la imagen a publicar pasa por el detector al subirse", () => {
    const guard = routerSource.indexOf('input.purpose === "publicar-imagen"');
    expect(guard).toBeGreaterThan(0);
    // The inspection call must sit inside that branch.
    const afterGuard = routerSource.slice(guard, guard + 400);
    expect(afterGuard).toContain("inspectPublishableImage");
  });

  it("el material de la fuente se guarda en una carpeta aparte", () => {
    expect(routerSource).toContain("crearnoticia/fuente");
    expect(routerSource).toContain("crearnoticia/publicar");
  });

  it("publicar vuelve a revisar la imagen y aborta si es un pantallazo", () => {
    expect(routerSource).toContain("verdict.isScreenshot");
    expect(routerSource).toContain("La imagen no se puede publicar");
  });

  it("la portada nunca se toma del pantallazo ni del video de la fuente", () => {
    // `publicar` accepts only the editor's own media; the evidence fields
    // (screenshotUrl / pastedText) belong to `extraer` alone.
    const publishStart = routerSource.indexOf("publicar: adminProcedure");
    expect(publishStart).toBeGreaterThan(0);
    const publishBlock = routerSource.slice(publishStart);
    expect(publishBlock).not.toContain("screenshotUrl");
    expect(publishBlock).not.toContain("pastedText");
  });

  it("el enlace es la primera opcion declarada en la interfaz", () => {
    expect(pageSource).toContain("primera opción");
    expect(pageSource).toContain("Siempre se intenta primero");
  });

  it("la interfaz advierte que el material de la fuente no se publica", () => {
    expect(pageSource).toContain("NUNCA se publica");
    expect(pageSource).toContain("El material de la fuente no se publicará");
  });

  it("la interfaz bloquea publicar cuando la imagen fue rechazada", () => {
    expect(pageSource).toContain("coverBlocked");
    expect(pageSource).toContain("disabled={publish.isPending || coverBlocked}");
  });
});

describe("detector de pantallazos por nombre de archivo", () => {
  const captures = [
    "Screenshot 2026-08-04 at 10.31.12.png",
    "screen shot final.jpg",
    "Captura de pantalla 2026-08-04.png",
    "pantallazo-crhoy.webp",
    "Screen Capture_2026.png",
    "/var/tmp/imagen pegada.png",
  ];

  it.each(captures)("rechaza %s", name => {
    expect(looksLikeScreenshotName(name)).toBe(true);
  });

  const legitimate = [
    "asamblea-legislativa-plenario.jpg",
    "IMG_4821.HEIC",
    "DSC_0093.jpg",
    "incendio-cartago-bomberos.png",
    "retrato-presidente.webp",
  ];

  it.each(legitimate)("acepta %s", name => {
    expect(looksLikeScreenshotName(name)).toBe(false);
  });

  it("tolera nombre ausente", () => {
    expect(looksLikeScreenshotName(undefined)).toBe(false);
  });

  it("mantiene un umbral de confianza exigente", () => {
    expect(REJECT_THRESHOLD).toBeGreaterThanOrEqual(60);
    expect(REJECT_THRESHOLD).toBeLessThanOrEqual(85);
  });
});

describe("lectura del enlace de la fuente", () => {
  it("detecta enlaces de Meta que exigen inicio de sesion", () => {
    expect(isMetaUrl("https://www.facebook.com/share/p/abc/")).toBe(true);
    expect(isMetaUrl("https://www.instagram.com/p/abc/")).toBe(true);
    expect(isMetaUrl("https://fb.watch/xyz/")).toBe(true);
    expect(isMetaUrl("https://www.crhoy.com/nacionales/nota/")).toBe(false);
  });

  it("extrae el dominio limpio para la atribucion", () => {
    expect(domainOf("https://www.crhoy.com/nacionales/x/")).toBe("crhoy.com");
    expect(domainOf("https://delfino.cr/2026/08/nota")).toBe("delfino.cr");
    expect(domainOf("no-es-una-url")).toBe("");
  });

  it("convierte HTML a texto sin scripts ni estilos", () => {
    const html = `
      <html><head><style>.a{color:red}</style><script>alert(1)</script></head>
      <body><nav>Menu</nav><article><h1>Titular</h1>
      <p>Primer parrafo del hecho.</p></article></body></html>`;
    const text = htmlToText(html);
    expect(text).toContain("Titular");
    expect(text).toContain("Primer parrafo del hecho.");
    expect(text).not.toContain("alert(1)");
    expect(text).not.toContain("color:red");
  });
});
