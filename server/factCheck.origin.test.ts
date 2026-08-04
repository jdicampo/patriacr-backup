import { describe, expect, it } from "vitest";
import { checkDraft, type DraftForCheck } from "./factCheck";

/**
 * Regression suite for the incident where the newsroom published stories the
 * model had written from memory, crediting outlets that never reported them
 * (a fabricated Alajuelense transfer attributed to crhoy.com, among others).
 *
 * The rule these tests lock in: an automated story is only publishable when it
 * carries a resolvable link to the original report, so any reader can check it.
 */

const draft = (over: Partial<DraftForCheck> = {}): DraftForCheck => ({
  title: "ICE anuncia cortes programados en varias zonas del pais",
  description:
    "La institucion detallo el cronograma de suspensiones del servicio para la proxima semana.",
  body: "x".repeat(600),
  section: "Nacionales",
  sourceName: "nacion.com",
  sourceUrl: "https://www.nacion.com/el-pais/cortes-de-electricidad/",
  sourcePublishedAt: Date.now() - 2 * 3_600_000,
  ...over,
});

describe("exigencia de enlace de origen real", () => {
  it("publica la nota cuando trae un enlace verificable al articulo original", () => {
    const verdict = checkDraft(draft());
    expect(verdict.verified).toBe(true);
    expect(verdict.problems).toEqual([]);
    expect(verdict.reason).toContain("https://www.nacion.com");
  });

  it("retiene la nota sin enlace de origen, el caso del contenido inventado", () => {
    const verdict = checkDraft(draft({ sourceUrl: null }));
    expect(verdict.verified).toBe(false);
    expect(verdict.problems.join(" ")).toContain("no se puede verificar");
  });

  it("retiene la nota cuando el enlace viene vacio o en blanco", () => {
    expect(checkDraft(draft({ sourceUrl: "" })).verified).toBe(false);
    expect(checkDraft(draft({ sourceUrl: "   " })).verified).toBe(false);
  });

  it("rechaza un enlace que no es una direccion http valida", () => {
    for (const bad of ["crhoy.com/nota", "javascript:alert(1)", "/noticia/x"]) {
      const verdict = checkDraft(draft({ sourceUrl: bad }));
      expect(verdict.verified).toBe(false);
      expect(verdict.problems.join(" ")).toContain("no es una direccion valida");
    }
  });

  it("rechaza el enlace cuyo dominio no esta en la lista blanca", () => {
    const verdict = checkDraft(
      draft({ sourceUrl: "https://portalinventado.example/nota" })
    );
    expect(verdict.verified).toBe(false);
    expect(verdict.problems.join(" ")).toContain("no esta en la lista");
  });

  it("exime a las notas escritas por un editor humano", () => {
    const verdict = checkDraft(
      draft({ sourceUrl: null, sourcePublishedAt: null, authoredByEditor: true })
    );
    expect(verdict.verified).toBe(true);
  });

  it("reproduce el caso Kenyel Mitchel: fuente creible sin enlace, retenida", () => {
    // The fabricated story cited "crhoy.com" — a whitelisted outlet — with no
    // link whatsoever. Under the old rules it passed; it must now be held.
    const verdict = checkDraft(
      draft({
        title: "Kenyel Mitchel regresa a Alajuelense",
        sourceName: "crhoy.com",
        sourceUrl: null,
        sourcePublishedAt: null,
      })
    );
    expect(verdict.verified).toBe(false);
  });
});
