/**
 * Stories from La Nación and CRHoy always wait for an editor.
 *
 * The gate is on the SOURCE and is deliberately independent of the fact-check
 * verdict: the editor asked for these two newsrooms to be approved by hand, so a
 * clean verdict must not release them.
 */
import { describe, expect, it } from "vitest";
import {
  approvalReason,
  DEFAULT_REVIEW_SOURCES,
  parseReviewSources,
  requiresApproval,
} from "../shared/reviewSources";

describe("lista de medios que requieren aprobacion", () => {
  it("arranca con los dos medios que pidio el editor", () => {
    expect(parseReviewSources(DEFAULT_REVIEW_SOURCES)).toEqual([
      "nacion.com",
      "crhoy.com",
    ]);
  });

  it("acepta lo que un editor escribiria de verdad", () => {
    // URLs completas, www, mayusculas, y separadores mezclados.
    expect(
      parseReviewSources("https://www.NACION.com/economia ; crhoy.com\nCRHoy.com")
    ).toEqual(["nacion.com", "crhoy.com"]);
  });

  it("una lista vacia no retiene a nadie", () => {
    expect(parseReviewSources("")).toEqual([]);
    expect(parseReviewSources(null)).toEqual([]);
    expect(requiresApproval("nacion.com", "")).toBe(false);
  });
});

describe("decision de retener una nota", () => {
  it("retiene La Nacion y CRHoy", () => {
    expect(requiresApproval("nacion.com", DEFAULT_REVIEW_SOURCES)).toBe(true);
    expect(requiresApproval("crhoy.com", DEFAULT_REVIEW_SOURCES)).toBe(true);
  });

  it("reconoce el medio aunque llegue como URL o con www", () => {
    expect(
      requiresApproval("https://www.crhoy.com/nota/x/", DEFAULT_REVIEW_SOURCES)
    ).toBe(true);
    expect(requiresApproval("www.nacion.com", DEFAULT_REVIEW_SOURCES)).toBe(true);
  });

  it("los subdominios de esos medios tambien esperan", () => {
    expect(requiresApproval("deportes.crhoy.com", DEFAULT_REVIEW_SOURCES)).toBe(
      true
    );
  });

  it("no confunde un dominio que solo termina parecido", () => {
    // Substring matching would hold these by mistake.
    expect(requiresApproval("micrhoy.com", DEFAULT_REVIEW_SOURCES)).toBe(false);
    expect(requiresApproval("lanacion.com.ar", DEFAULT_REVIEW_SOURCES)).toBe(
      false
    );
    expect(requiresApproval("crhoy.com.mx", DEFAULT_REVIEW_SOURCES)).toBe(false);
  });

  it("deja pasar a los demas medios", () => {
    for (const domain of [
      "presidencia.go.cr",
      "diarioextra.com",
      "reuters.com",
      "digital506.com",
    ]) {
      expect(requiresApproval(domain, DEFAULT_REVIEW_SOURCES)).toBe(false);
    }
  });

  it("sin fuente no hay retencion por origen", () => {
    expect(requiresApproval(null, DEFAULT_REVIEW_SOURCES)).toBe(false);
    expect(requiresApproval("", DEFAULT_REVIEW_SOURCES)).toBe(false);
    expect(requiresApproval("no es un dominio", DEFAULT_REVIEW_SOURCES)).toBe(
      false
    );
  });

  it("la lista es editable: agregar un medio lo retiene", () => {
    expect(requiresApproval("diarioextra.com", "diarioextra.com")).toBe(true);
    // Y quitarlo lo libera.
    expect(requiresApproval("nacion.com", "diarioextra.com")).toBe(false);
  });
});

describe("motivo que se guarda en la nota", () => {
  it("nombra el medio, para que la cola se explique sola", () => {
    const reason = approvalReason("https://www.crhoy.com/nota");
    expect(reason).toContain("crhoy.com");
    expect(reason.toLowerCase()).toContain("aprobacion");
  });
});

describe("la puerta esta cableada en los dos flujos", () => {
  it("el flujo automatico decide con requiresApproval", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("server/newsroom.ts", "utf8");
    expect(source).toContain("requiresApproval");
    // The verdict must not be able to release a held note.
    expect(source).toMatch(/publishable\s*=\s*goLive\s*&&\s*!truncated\s*&&\s*!needsApproval/);
  });

  it("el flujo de crear nota desde enlace tambien", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("server/routers/crearNoticia.ts", "utf8");
    expect(source).toContain("requiresApproval");
    expect(source).toMatch(/goLive\s*=\s*input\.publicar\s*&&\s*!needsApproval/);
  });

  it("la lista se puede guardar desde el panel", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("server/routers/admin.ts", "utf8")).toContain(
      "reviewSources: z.string()"
    );
    expect(
      readFileSync("client/src/pages/admin/Automation.tsx", "utf8")
    ).toContain("Medios que siempre requieren aprobación");
  });

  it("la cola muestra el motivo de la retencion", async () => {
    const { readFileSync } = await import("node:fs");
    const queue = readFileSync("client/src/pages/admin/ReviewQueue.tsx", "utf8");
    expect(queue).toContain("item.factCheckNote");
    expect(queue).toContain("Fuente:");
  });
});
