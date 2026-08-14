/**
 * Guards the deferred Meta Pixel installation.
 *
 * Two things can silently break tracking and neither shows up as an error:
 *   - the deferred loader disappearing during an unrelated head edit;
 *   - the SPA reporting only the first load, which is what the raw snippet does on
 *     its own. PatriaCR never reloads the document when a reader opens a story, so
 *     without the per-route event the pixel would count landings and nothing else.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { META_PIXEL_ID, shouldTrack } from "../client/src/lib/metaPixel";

const html = readFileSync(join(process.cwd(), "client/index.html"), "utf8");
const app = readFileSync(join(process.cwd(), "client/src/App.tsx"), "utf8");
const loader = readFileSync(
  join(process.cwd(), "client/src/components/DeferredThirdPartyScripts.tsx"),
  "utf8"
);

describe("cargador diferido de Meta Pixel", () => {
  it("inicializa el pixel con el identificador entregado", () => {
    expect(loader).toContain('target.fbq("init", META_PIXEL_ID)');
  });

  it("registra la primera vista de página al activar terceros", () => {
    expect(loader).toContain('target.fbq("track", "PageView")');
  });

  it("carga el script de eventos de Facebook", () => {
    expect(loader).toContain("connect.facebook.net/en_US/fbevents.js");
  });

  it("no bloquea el documento inicial con el snippet de terceros", () => {
    expect(html).not.toContain("connect.facebook.net/en_US/fbevents.js");
    expect(html).not.toContain("googletagmanager.com/gtag/js");
  });

  it("activa la medición después de interacción o una ventana pasiva", () => {
    expect(loader).toContain('window.addEventListener("pointerdown", activate');
    expect(loader).toContain('window.addEventListener("scroll", activate');
    expect(loader).toContain("60_000");
  });

  it("no rompe la analítica que ya estaba instalada", () => {
    expect(loader).toContain("G-1RV42TWQVY");
    expect(html).toContain("ca-pub-3027867043533831");
  });
});

describe("registro por cambio de ruta", () => {
  it("App.tsx observa la ubicación y reporta la vista", () => {
    expect(app).toContain("useLocation");
    expect(app).toContain("trackPageView");
  });

  it("no reporta la primera carga, ya contada por el snippet", () => {
    expect(shouldTrack("/", null)).toBe(false);
  });

  it("reporta al navegar a otra ruta", () => {
    expect(shouldTrack("/noticia/ejemplo", "/")).toBe(true);
    expect(shouldTrack("/seccion/deportes", "/noticia/ejemplo")).toBe(true);
  });

  it("no reporta dos veces la misma ruta", () => {
    expect(shouldTrack("/noticia/ejemplo", "/noticia/ejemplo")).toBe(false);
  });
});
