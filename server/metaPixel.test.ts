/**
 * Guards the Meta Pixel installation.
 *
 * Two things can silently break tracking and neither shows up as an error:
 *   - the snippet disappearing from `index.html` during an unrelated head edit;
 *   - the SPA reporting only the first load, which is what the raw snippet does on
 *     its own. PatriaCR never reloads the document when a reader opens a story, so
 *     without the per-route event the pixel would count landings and nothing else.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { META_PIXEL_ID, shouldTrack } from "../client/src/lib/metaPixel";

const html = readFileSync(join(process.cwd(), "client/index.html"), "utf8");
const app = readFileSync(join(process.cwd(), "client/src/App.tsx"), "utf8");

describe("código base del pixel en index.html", () => {
  it("inicializa el pixel con el identificador entregado", () => {
    expect(html).toContain(`fbq("init", "${META_PIXEL_ID}")`);
  });

  it("registra la primera vista de página", () => {
    expect(html).toContain('fbq("track", "PageView")');
  });

  it("carga el script de eventos de Facebook", () => {
    expect(html).toContain("connect.facebook.net/en_US/fbevents.js");
  });

  it("incluye el respaldo sin JavaScript", () => {
    expect(html).toContain(`facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView`);
  });

  it("coloca el noscript en el body, no en el head", () => {
    // <noscript> may not hold an <img> inside <head>: doing so makes the document
    // unparseable and the build fails.
    const headEnd = html.indexOf("</head>");
    const noscript = html.indexOf("<noscript");
    expect(noscript).toBeGreaterThan(headEnd);
  });

  it("no rompe la analítica que ya estaba instalada", () => {
    expect(html).toContain("G-1RV42TWQVY");
    expect(html).toContain("ca-pub-3027867043533831");
  });
});

describe("el snippet realmente se ejecuta", () => {
  /**
   * Runs the snippet in a fake DOM. A syntax slip inside the minified loader would
   * pass every text assertion above and still leave the pixel dead in production,
   * so this executes it and inspects what it queued.
   */
  const run = () => {
    const snippet = html.match(
      /!\(function \(f, b, e, v, n, t, s\)[\s\S]*?fbq\("track", "PageView"\);/
    );
    if (!snippet) throw new Error("El snippet del pixel no está en index.html.");

    const inserted: string[] = [];
    const sandbox: Record<string, unknown> = {
      document: {
        createElement: () => ({
          set src(value: string) {
            inserted.push(value);
          },
        }),
        getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }],
      },
    };
    // In a real page `f.fbq = …` creates a global because `f` is `window`.
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(snippet[0], sandbox);
    return { fbq: sandbox.fbq as { version?: string; queue?: unknown[] }, inserted };
  };

  it("deja fbq disponible y con la versión esperada", () => {
    const { fbq } = run();
    expect(typeof fbq).toBe("function");
    expect(fbq.version).toBe("2.0");
  });

  it("inyecta el script de eventos de Facebook", () => {
    const { inserted } = run();
    expect(inserted[0]).toBe("https://connect.facebook.net/en_US/fbevents.js");
  });

  it("encola init con el identificador y la vista de página", () => {
    const { fbq } = run();
    const queued = (fbq.queue ?? []).map(entry =>
      Array.from(entry as ArrayLike<unknown>)
    );
    expect(queued).toEqual([
      ["init", META_PIXEL_ID],
      ["track", "PageView"],
    ]);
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
