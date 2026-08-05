import { describe, expect, it } from "vitest";
import {
  buildArticleUrl,
  evaluateGate,
  readSocialSettings,
  type SocialSettings,
} from "./socialQueue";
import {
  SOCIAL_BACKLOG_GAP_MINUTES,
  SOCIAL_BACKLOG_TARGET,
} from "../shared/sections";

const baseSettings: SocialSettings = {
  enabled: true,
  toFacebook: true,
  toInstagram: false,
  linkInComment: true,
  maxPerDay: 18,
  minGapMinutes: 20,
  backlogTarget: 10,
  minRating: 4,
  siteUrl: "https://patriacr.com",
};

const minutesAgo = (now: Date, minutes: number) =>
  new Date(now.getTime() - minutes * 60_000);

describe("readSocialSettings", () => {
  it("aplica los valores acordados cuando no hay configuración guardada", () => {
    const settings = readSocialSettings({});
    expect(settings.minGapMinutes).toBe(20);
    expect(settings.backlogTarget).toBe(SOCIAL_BACKLOG_TARGET);
    expect(settings.maxPerDay).toBeGreaterThanOrEqual(10);
    expect(settings.maxPerDay).toBeLessThanOrEqual(20);
    expect(settings.siteUrl).toContain("patriacr.com");
  });

  it("mantiene el tope diario dentro del rango de 10 a 20", () => {
    expect(readSocialSettings({ socialMaxPerDay: "3" }).maxPerDay).toBe(10);
    expect(readSocialSettings({ socialMaxPerDay: "40" }).maxPerDay).toBe(20);
  });

  it("nunca permite una separación menor a 15 minutos", () => {
    // Floor lowered from 20 to 15 at the owner's request; anything below is clamped.
    expect(
      readSocialSettings({ socialMinGapMinutes: "5" }).minGapMinutes
    ).toBe(15);
    expect(
      readSocialSettings({ socialMinGapMinutes: "15" }).minGapMinutes
    ).toBe(15);
  });

  it("acepta la tanda de 15 minutos pedida por el dueño", () => {
    const settings = readSocialSettings({ socialMinGapMinutes: "15" });
    const decision = evaluateGate({
      // `readSocialSettings` defaults `enabled` to false, so the flag comes from
      // baseSettings; only the gap is taken from the parsed config.
      settings: { ...baseSettings, minGapMinutes: settings.minGapMinutes, backlogTarget: 0 },
      network: "facebook",
      backlogPosted: 0,
      postedLast24h: 2,
      lastPostedAt: new Date(Date.now() - 15 * 60_000),
      now: new Date(),
    });
    expect(decision.allowed).toBe(true);
  });
});

describe("evaluateGate — fase de historial", () => {
  const now = new Date("2026-08-05T12:00:00Z");

  it("arranca en la fase de historial cuando no se ha publicado nada", () => {
    const decision = evaluateGate({
      settings: baseSettings,
      network: "facebook",
      backlogPosted: 0,
      postedLast24h: 0,
      lastPostedAt: null,
      now,
    });
    expect(decision).toEqual({ allowed: true, phase: "backlog", waitMinutes: 0 });
  });

  it("exige 30 minutos entre publicaciones del historial", () => {
    const decision = evaluateGate({
      settings: baseSettings,
      network: "facebook",
      backlogPosted: 3,
      postedLast24h: 3,
      lastPostedAt: minutesAgo(now, 21),
      now,
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) {
      expect(decision.waitMinutes).toBe(SOCIAL_BACKLOG_GAP_MINUTES - 21);
    }
  });

  it("libera la publicación del historial pasados los 30 minutos", () => {
    const decision = evaluateGate({
      settings: baseSettings,
      network: "facebook",
      backlogPosted: 3,
      postedLast24h: 3,
      lastPostedAt: minutesAgo(now, SOCIAL_BACKLOG_GAP_MINUTES),
      now,
    });
    expect(decision.allowed).toBe(true);
    if (decision.allowed) expect(decision.phase).toBe("backlog");
  });

  it("el tope diario no frena el historial, que es una carga de una sola vez", () => {
    const decision = evaluateGate({
      settings: baseSettings,
      network: "facebook",
      backlogPosted: 9,
      postedLast24h: 30,
      lastPostedAt: minutesAgo(now, 45),
      now,
    });
    expect(decision.allowed).toBe(true);
  });

  it("pasa a la fase diaria al completar las 10 del historial", () => {
    const decision = evaluateGate({
      settings: baseSettings,
      network: "facebook",
      backlogPosted: 10,
      postedLast24h: 10,
      lastPostedAt: minutesAgo(now, 25),
      now,
    });
    expect(decision.allowed).toBe(true);
    if (decision.allowed) expect(decision.phase).toBe("daily");
  });
});

describe("evaluateGate — fase diaria", () => {
  const now = new Date("2026-08-05T12:00:00Z");
  const daily = { ...baseSettings, backlogTarget: 0 };

  it("exige la separación mínima de 20 minutos", () => {
    const decision = evaluateGate({
      settings: daily,
      network: "facebook",
      backlogPosted: 0,
      postedLast24h: 2,
      lastPostedAt: minutesAgo(now, 12),
      now,
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.waitMinutes).toBe(8);
  });

  it("publica cuando ya pasaron los 20 minutos", () => {
    const decision = evaluateGate({
      settings: daily,
      network: "facebook",
      backlogPosted: 0,
      postedLast24h: 2,
      lastPostedAt: minutesAgo(now, 20),
      now,
    });
    expect(decision.allowed).toBe(true);
    if (decision.allowed) expect(decision.phase).toBe("daily");
  });

  it("respeta el tope diario configurado", () => {
    const decision = evaluateGate({
      settings: daily,
      network: "facebook",
      backlogPosted: 0,
      postedLast24h: 18,
      lastPostedAt: minutesAgo(now, 90),
      now,
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toContain("tope diario");
  });

  it("no bloquea nada si el sistema está apagado, solo lo informa", () => {
    const decision = evaluateGate({
      settings: { ...daily, enabled: false },
      network: "facebook",
      backlogPosted: 0,
      postedLast24h: 0,
      lastPostedAt: null,
      now,
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toContain("apagada");
  });

  it("frena Instagram en su tope duro de 24 horas aunque el tope propio lo permita", () => {
    const decision = evaluateGate({
      settings: { ...daily, maxPerDay: 20 },
      network: "instagram",
      backlogPosted: 0,
      postedLast24h: 25,
      lastPostedAt: minutesAgo(now, 90),
      now,
    });
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) expect(decision.reason).toContain("Instagram");
  });
});

describe("buildArticleUrl", () => {
  it("arma el enlace del comentario sobre el dominio configurado", () => {
    expect(buildArticleUrl("https://patriacr.com", "nota-ejemplo")).toBe(
      "https://patriacr.com/noticia/nota-ejemplo"
    );
  });

  it("tolera una barra final en el dominio", () => {
    expect(buildArticleUrl("https://patriacr.com/", "nota-ejemplo")).toBe(
      "https://patriacr.com/noticia/nota-ejemplo"
    );
  });
});
