import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const schema = read("drizzle/schema.ts");
const publicRouter = read("server/routers/public.ts");
const cards = read("client/src/components/ArticleCards.tsx");
const app = read("client/src/App.tsx");
const documentHtml = read("client/index.html");
const adminShell = read("client/src/components/admin/AdminShell.tsx");
const variants = read("server/imageVariants.ts");
const thirdParties = read("client/src/components/DeferredThirdPartyScripts.tsx");
const adSlot = read("client/src/components/AdSlot.tsx");
const subscribePopup = read("client/src/components/SubscribePopup.tsx");

describe("optimizaciones de rendimiento de portada", () => {
  it("conserva la portada original y guarda derivados WebP para titular y tarjetas", () => {
    expect(schema).toContain('imageHeroUrl: text("imageHeroUrl")');
    expect(schema).toContain('imageCardUrl: text("imageCardUrl")');
    expect(variants).toContain("width: 1600");
    expect(variants).toContain("width: 720");
    expect(variants).toContain('"image/webp"');
  });

  it("expone los derivados al sitio público y prioriza solo la portada principal", () => {
    expect(publicRouter).toContain("imageHeroUrl: row.imageHeroUrl ?? null");
    expect(publicRouter).toContain("imageCardUrl: row.imageCardUrl ?? null");
    expect(cards).toContain('fetchPriority={isHero ? "high" : "low"}');
    expect(cards).toContain('loading={isHero ? "eager" : "lazy"}');
    expect(cards).toContain('article.imageCardUrl || article.imageUrl');
    expect(cards).toContain('article.imageHeroUrl || article.imageUrl');
  });

  it("no arrastra páginas ni fuentes administrativas a la carga pública", () => {
    expect(app).toContain('lazy(() => import("./pages/admin/Overview"))');
    expect(app).toContain("<Suspense fallback={<RouteLoading />}>");
    expect(documentHtml).not.toContain("family=Inter:wght@400");
    expect(adminShell).toContain('id = "patriacr-admin-fonts"');
  });

  it("difiere terceros y anuncios sin retirar la verificación de AdSense", () => {
    expect(documentHtml).toContain('name="google-adsense-account"');
    expect(documentHtml).not.toContain("googletagmanager.com/gtag/js");
    expect(documentHtml).not.toContain("connect.facebook.net/en_US/fbevents.js");
    expect(thirdParties).toContain("THIRD_PARTY_READY_EVENT");
    expect(thirdParties).toContain("60_000");
    expect(adSlot).toContain("thirdPartyReady && fill === \"adsense\"");
  });

  it("retrasa la suscripción inicial y la adelanta solo después de interacción", () => {
    expect(subscribePopup).toContain("FALLBACK_DELAY_MS = 60_000");
    expect(subscribePopup).toContain("INTERACTION_DELAY_MS = 3_000");
    expect(subscribePopup).toContain('window.addEventListener("scroll", onInteraction');
  });
});
