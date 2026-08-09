import { describe, expect, it } from "vitest";
import { checkDraft, MIN_BODY_LENGTH } from "./factCheck";
import {
  isTrustedSource,
  TRUSTED_SOURCES,
  TRUSTED_SUFFIXES,
} from "../shared/trustedSources";
import { CONFIG_DEFAULTS, CONFIG_KEYS } from "../shared/sections";

/**
 * The source gate is what makes unattended publishing acceptable, so both the
 * whitelist lookup and the draft decision are covered directly.
 */

const body = "Parrafo de prueba con suficiente extension. ".repeat(20);

const draft = (overrides: Partial<Parameters<typeof checkDraft>[0]> = {}) =>
  checkDraft({
    title: "Titular de prueba",
    description: "Bajada de prueba con contexto suficiente.",
    body,
    section: "Nacionales",
    sourceName: "nacion.com",
    sourceUrl: "https://www.nacion.com/el-pais/nota-de-prueba/",
    ...overrides,
  });

describe("isTrustedSource", () => {
  it("acepta medios costarricenses e internacionales de la lista", () => {
    expect(isTrustedSource("nacion.com")).toBe(true);
    expect(isTrustedSource("teletica.com")).toBe(true);
    expect(isTrustedSource("reuters.com")).toBe(true);
    expect(isTrustedSource("apnews.com")).toBe(true);
  });

  it("acepta cualquier sitio oficial por sufijo institucional", () => {
    expect(isTrustedSource("presidencia.go.cr")).toBe(true);
    expect(isTrustedSource("micitt.go.cr")).toBe(true);
    expect(isTrustedSource("ucr.ac.cr")).toBe(true);
    expect(isTrustedSource("bccr.fi.cr")).toBe(true);
    expect(isTrustedSource("noaa.gov")).toBe(true);
  });

  it("acepta subdominios de un medio confiable", () => {
    expect(isTrustedSource("verne.elpais.com")).toBe(true);
    expect(isTrustedSource("blogs.microsoft.com")).toBe(true);
  });

  it("rechaza dominios desconocidos, blogs y agregadores", () => {
    expect(isTrustedSource("noticiasfalsas24.com")).toBe(false);
    expect(isTrustedSource("miblog.wordpress.com")).toBe(false);
    expect(isTrustedSource("medium.com")).toBe(false);
    expect(isTrustedSource("facebook.com")).toBe(false);
  });

  it("rechaza valores vacios o nulos", () => {
    expect(isTrustedSource("")).toBe(false);
    expect(isTrustedSource(null)).toBe(false);
    expect(isTrustedSource(undefined)).toBe(false);
    expect(isTrustedSource("   ")).toBe(false);
  });

  it("no confunde un dominio que solo termina parecido", () => {
    // "falsonacion.com" no debe pasar por terminar en "nacion.com".
    expect(isTrustedSource("falsonacion.com")).toBe(false);
  });

  it("mantiene una lista blanca sin duplicados y ordenada", () => {
    expect(new Set(TRUSTED_SOURCES).size).toBe(TRUSTED_SOURCES.length);
    expect([...TRUSTED_SOURCES].sort()).toEqual([...TRUSTED_SOURCES]);
    expect(TRUSTED_SOURCES.length).toBeGreaterThan(100);
    expect(TRUSTED_SUFFIXES).toContain(".go.cr");
  });
});

describe("checkDraft", () => {
  it("aprueba una nota completa que cita una fuente confiable", () => {
    const verdict = draft();
    expect(verdict.verified).toBe(true);
    expect(verdict.confidence).toBe(100);
    expect(verdict.problems).toEqual([]);
    expect(verdict.reason).toContain("nacion.com");
  });

  it("retiene la nota cuando no cita ninguna fuente", () => {
    const verdict = draft({ sourceName: null });
    expect(verdict.verified).toBe(false);
    expect(verdict.problems[0]).toContain("no cita");
  });

  it("retiene la nota cuando la fuente no es confiable", () => {
    const verdict = draft({ sourceName: "portalinventado.net" });
    expect(verdict.verified).toBe(false);
    expect(verdict.reason).toContain("portalinventado.net");
  });

  it("retiene la nota cuando el cuerpo es demasiado corto", () => {
    const verdict = draft({ body: "Muy corto." });
    expect(verdict.verified).toBe(false);
    expect(verdict.problems.join(" ")).toContain("corto");
    expect(MIN_BODY_LENGTH).toBeGreaterThan(0);
  });

  it("retiene la nota cuando falta titular o bajada", () => {
    expect(draft({ title: "  " }).verified).toBe(false);
    expect(draft({ description: "" }).verified).toBe(false);
  });

  it("retiene la nota cuando el cuerpo trae enlaces sin procesar", () => {
    const verdict = draft({ body: `${body} Ver https://otromedio.com/nota` });
    expect(verdict.verified).toBe(false);
    expect(verdict.problems.join(" ")).toContain("enlaces");
  });

  it("acumula todos los problemas encontrados", () => {
    const verdict = draft({ sourceName: "", title: "", body: "corto" });
    expect(verdict.problems.length).toBeGreaterThanOrEqual(3);
  });
});

describe("configuracion de publicacion automatica", () => {
  it("la publicacion automatica viene apagada", () => {
    // El editor sube la imagen de cada nota, asi que nada sale sin su mano: una
    // nota sin portada no se puede publicar, y de ahi el cambio del valor por
    // defecto.
    expect(CONFIG_KEYS.autoPublish).toBe("autoPublish");
    expect(CONFIG_DEFAULTS[CONFIG_KEYS.autoPublish]).toBe("false");
  });
});
