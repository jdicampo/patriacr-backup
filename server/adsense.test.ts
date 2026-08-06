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

const read = (relative: string) =>
  readFileSync(join(process.cwd(), relative), "utf8");

const indexHtml = read("client/index.html");
const adSenseUnit = read("client/src/components/AdSenseUnit.tsx");
const adSlot = read("client/src/components/AdSlot.tsx");

const PUBLISHER = "ca-pub-3027867043533831";

describe("cargador de AdSense en el documento", () => {
  it("declara el publisher una sola vez, sin duplicar la biblioteca", () => {
    const loaders = indexHtml.match(/adsbygoogle\.js/g) ?? [];
    expect(loaders).toHaveLength(1);
    expect(indexHtml).toContain(`adsbygoogle.js?client=${PUBLISHER}`);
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
