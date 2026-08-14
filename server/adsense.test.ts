/**
 * Guards the wiring of the real AdSense unit in the top ad well.
 *
 * Google's own snippet cannot be pasted into a client-routed app: it assumes a
 * full page load, so it pushes inline, exactly once, against an `<ins>` that is
 * guaranteed laid out and empty. These checks pin down the three deviations that
 * make it work here — one loader, a per-route `<ins>`, and a push that waits for
 * width — and the reserved height that keeps the arriving ad from shoving the
 * page down.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveAdFill } from "../client/src/lib/houseAds";

const read = (relative: string) =>
  readFileSync(join(process.cwd(), relative), "utf8");

const indexHtml = read("client/index.html");
const deferredThirdParties = read("client/src/components/DeferredThirdPartyScripts.tsx");
const adSenseUnit = read("client/src/components/AdSenseUnit.tsx");
const adSlot = read("client/src/components/AdSlot.tsx");
const articlePage = read("client/src/pages/Article.tsx");
const homePage = read("client/src/pages/Home.tsx");
const sectionPage = read("client/src/pages/Section.tsx");
const sharedSections = read("shared/sections.ts");
const publicRouter = read("server/routers/public.ts");
const adminRouter = read("server/routers/admin.ts");
const settingsPage = read("client/src/pages/admin/Settings.tsx");

const PUBLISHER = "ca-pub-3027867043533831";

describe("cargador de AdSense en el documento", () => {
  it("declara el publisher una sola vez en el cargador diferido", () => {
    const loaders = deferredThirdParties.match(/adsbygoogle\.js/g) ?? [];
    expect(loaders).toHaveLength(1);
    expect(deferredThirdParties).toContain(`adsbygoogle.js?client=${PUBLISHER}`);
    expect(indexHtml).not.toContain("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js");
  });

  it("mantiene la meta de verificacion de la cuenta", () => {
    expect(indexHtml).toContain(
      `<meta name="google-adsense-account" content="${PUBLISHER}" />`
    );
  });

  it("no repite el push en linea del fragmento de Google", () => {
    // The inline `push({})` is a no-op in a SPA and would fire before the slot
    // is mounted; the component owns that call instead.
    expect(indexHtml).not.toMatch(/adsbygoogle\s*=\s*window\.adsbygoogle/);
  });
});

describe("unidad de anuncio adaptada a la navegacion sin recarga", () => {
  it("declara la unidad con el formato responsive pedido", () => {
    expect(adSenseUnit).toContain('data-ad-format="auto"');
    expect(adSenseUnit).toContain('data-full-width-responsive="true"');
    expect(adSenseUnit).toContain('className="adsbygoogle"');
  });

  it("espera a que el contenedor tenga ancho antes de pedir el anuncio", () => {
    // Pushing at width 0 makes Google log availableWidth=0 and skip the fill.
    expect(adSenseUnit).toContain("ResizeObserver");
    expect(adSenseUnit).toContain("contentRect.width > 0");
    expect(adSenseUnit).toMatch(/if \(!ready \|\| pushedRef\.current\) return;/);
  });

  it("empuja una sola vez por montaje y sobrevive a un fallo del cargador", () => {
    expect(adSenseUnit).toContain("pushedRef.current = true");
    expect(adSenseUnit).toContain("window.adsbygoogle.push({})");
    expect(adSenseUnit).toMatch(/try \{[\s\S]*catch/);
  });

  it("tiene salida para navegadores sin ResizeObserver", () => {
    expect(adSenseUnit).toContain('typeof ResizeObserver === "undefined"');
  });

  it("reserva altura en el contenedor y en el propio ins", () => {
    expect(adSenseUnit).toContain("style={{ minHeight }}");
    expect(adSenseUnit).toContain('width: "100%", minHeight');
  });
});

describe("unidad fluida in-article para el cuerpo de las notas", () => {
  it("usa el layout y el formato que exige Google, no display/auto", () => {
    // A fluid unit sizes itself from the surrounding text; forcing `auto` on it
    // misrenders the block.
    expect(adSenseUnit).toContain('data-ad-layout="in-article"');
    expect(adSenseUnit).toContain('data-ad-format="fluid"');
    expect(adSenseUnit).toContain('textAlign: "center"');
  });

  it("no le aplica full-width-responsive, que es propio del banner", () => {
    const fluidBlock = adSenseUnit.slice(
      adSenseUnit.indexOf("inArticle ? ("),
      adSenseUnit.indexOf(") : (")
    );
    expect(fluidBlock).not.toContain("data-full-width-responsive");
    expect(fluidBlock).not.toContain('data-ad-format="auto"');
  });

  it("el pozo en-contenido pide la variante fluida y el resto la de display", () => {
    expect(adSlot).toMatch(/top:\s*"display"/);
    expect(adSlot).toMatch(/sidebar:\s*"display"/);
    expect(adSlot).toMatch(/"in-content":\s*"in-article"/);
    expect(adSlot).toContain("variant={LIVE_VARIANT[placement]}");
  });
});

describe("integracion en el pozo publicitario", () => {
  it("remonta la unidad al cambiar de ruta", () => {
    // Without a fresh element per route Google throws "All ins elements already
    // have ads in them" on the second push.
    expect(adSlot).toContain("useLocation");
    expect(adSlot).toContain("key={`${pathname}:${placement}:${slotId}`}");
  });

  it("reserva 90px en escritorio y 100px en movil para el banner superior", () => {
    expect(adSlot).toMatch(/top:\s*\{\s*desktop:\s*90,\s*mobile:\s*100\s*\}/);
    expect(adSlot).toContain("LIVE_MIN_HEIGHT[placement].mobile");
    expect(adSlot).toContain("LIVE_MIN_HEIGHT[placement].desktop");
  });

  it("ya no empuja desde el pozo: esa responsabilidad vive en la unidad", () => {
    expect(adSlot).not.toContain("adsbygoogle.push");
    expect(adSlot).not.toContain("declare global");
  });

  it("entrega el ancho completo a la unidad", () => {
    expect(adSlot).toContain('className="w-full"');
  });
});

describe("separacion entre la banda de listados y el bloque de la nota", () => {
  it("cada uno tiene su propia clave de configuracion", () => {
    // One unit per position keeps the AdSense report per-position; merging them
    // would also force one format onto a placement it does not suit.
    expect(sharedSections).toContain("adsenseSlotHomeMid");
    expect(sharedSections).toContain("adsenseSlotInContent");
  });

  it("la nueva clave viaja al navegador y es editable desde el panel", () => {
    expect(publicRouter).toContain("CONFIG_KEYS.adsenseSlotHomeMid");
    expect(adminRouter).toContain("adsenseSlotHomeMid: z.string()");
    expect(settingsPage).toContain('key: "adsenseSlotHomeMid"');
  });

  it("las bandas de portada y seccion usan el espacio de listados", () => {
    expect(homePage).not.toContain('placement="in-content"');
    expect(sectionPage).not.toContain('placement="in-content"');
    expect(homePage).toContain('placement="home-mid"');
    expect(sectionPage).toContain('placement="home-mid"');
  });

  it("la unidad fluida queda solo dentro del cuerpo de la nota", () => {
    const inContent = articlePage.match(/placement="in-content"/g) ?? [];
    expect(inContent).toHaveLength(1);
    // ...and it is placed between two runs of body text, not after the story,
    // which is what the fluid format is designed for.
    const adAt = articlePage.indexOf('placement="in-content"');
    expect(articlePage.lastIndexOf("layout.lead", adAt)).toBeGreaterThan(-1);
    expect(articlePage.indexOf("layout.rest", adAt)).toBeGreaterThan(adAt);
  });
});

describe("corte del cuerpo para el anuncio dentro de la nota", () => {
  it("exige parrafos suficientes antes y despues del anuncio", () => {
    expect(articlePage).toContain("const MIN_BEFORE_AD = 3");
    expect(articlePage).toContain("const MIN_AFTER_AD = 2");
    expect(articlePage).toContain(
      "if (paragraphs.length < MIN_BEFORE_AD + MIN_AFTER_AD)"
    );
  });

  it("las notas cortas se muestran enteras y sin anuncio intercalado", () => {
    // planBody returns the whole body as `lead` and leaves `rest` null; the ad is
    // only rendered when `rest` exists.
    expect(articlePage).toContain("{ lead: body, middle: null, rest: null }");
    expect(articlePage).toContain("{layout.rest && (");
  });
});

/**
 * Fallback when Google answers a unit with no ad.
 *
 * Mirrors the resolution in AdSlot: an `unfilled` verdict demotes a live unit
 * back to the house creative, so the reserved height is never left blank under
 * a "Publicidad" label.
 */
const resolveWell = ({
  fill,
  unfilled,
  houseAdsEnabled,
}: {
  fill: "adsense" | "house" | "empty";
  unfilled: boolean;
  houseAdsEnabled: boolean;
}) => {
  const live = fill === "adsense" && !unfilled;
  const house =
    fill === "house" || (fill === "adsense" && unfilled && houseAdsEnabled);
  if (live) return "adsense" as const;
  if (house) return "house" as const;
  return "empty" as const;
};

describe("respaldo cuando Google no llena la unidad", () => {
  it("el interruptor de publicidad propia llega al navegador", () => {
    // Without this the switch in Settings is inert: configFlag falls back to the
    // shared default and the site ignores whatever the editor chose.
    expect(publicRouter).toContain("CONFIG_KEYS.houseAdsEnabled");
  });

  it("apagar AdSense manda a todos los espacios a la publicidad propia", () => {
    // resolveAdFill returns "house" for every placement when adsenseEnabled is
    // false, regardless of whether that placement has a slot id saved.
    expect(
      resolveAdFill({
        adsenseEnabled: false,
        clientId: PUBLISHER,
        slotId: "6506058939",
        houseAdsEnabled: true,
      })
    ).toBe("house");
    expect(
      resolveAdFill({
        adsenseEnabled: false,
        clientId: PUBLISHER,
        slotId: "",
        houseAdsEnabled: true,
      })
    ).toBe("house");
  });

  it("escucha el veredicto que Google escribe en el ins", () => {
    expect(adSenseUnit).toContain('attributeFilter: ["data-ad-status"]');
    expect(adSenseUnit).toContain('status === "unfilled"');
    expect(adSenseUnit).toContain("MutationObserver");
  });

  it("deja de observar en cuanto Google contesta, sea cual sea la respuesta", () => {
    expect(adSenseUnit).toContain('return status === "filled";');
    expect(adSenseUnit).toContain("observer.disconnect()");
  });

  it("el pozo olvida el veredicto al cambiar de ruta", () => {
    // The next route mounts a new unit and deserves its own verdict.
    expect(adSlot).toContain(
      "useEffect(() => setUnfilled(false), [pathname, placement, slotId])"
    );
  });

  it("muestra el anuncio real mientras Google no diga lo contrario", () => {
    expect(
      resolveWell({ fill: "adsense", unfilled: false, houseAdsEnabled: true })
    ).toBe("adsense");
  });

  it("cae en la creatividad de casa cuando la unidad queda sin relleno", () => {
    expect(
      resolveWell({ fill: "adsense", unfilled: true, houseAdsEnabled: true })
    ).toBe("house");
  });

  it("no resucita la creatividad de casa si el editor la apago", () => {
    expect(
      resolveWell({ fill: "adsense", unfilled: true, houseAdsEnabled: false })
    ).toBe("empty");
  });

  it("deja intacto el pozo que ya era de casa", () => {
    expect(
      resolveWell({ fill: "house", unfilled: false, houseAdsEnabled: true })
    ).toBe("house");
  });
});
