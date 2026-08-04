import { describe, expect, it } from "vitest";
import { checkDraft, type DraftForCheck } from "./factCheck";
import { FRESHNESS_DEFAULT_HOURS } from "../shared/sections";

const hoursAgo = (hours: number) => Date.now() - hours * 3_600_000;

/** A draft that passes every rule except the one under test. */
const draft = (over: Partial<DraftForCheck> = {}): DraftForCheck => ({
  title: "Asamblea aprueba el presupuesto para 2027",
  description:
    "El plenario legislativo voto en segundo debate el plan de gasto del proximo ano.",
  body: "x".repeat(600),
  section: "Politica",
  sourceName: "nacion.com",
  sourceUrl: "https://www.nacion.com/el-pais/presupuesto-2027/",
  ...over,
});

describe("puerta de frescura en el filtro editorial", () => {
  it("publica una nota cuyo origen es reciente", () => {
    const verdict = checkDraft(draft({ sourcePublishedAt: hoursAgo(2) }));
    expect(verdict.verified).toBe(true);
    expect(verdict.problems).toEqual([]);
  });

  it("retiene una nota cuyo origen excede la ventana", () => {
    const verdict = checkDraft(draft({ sourcePublishedAt: hoursAgo(72) }));
    expect(verdict.verified).toBe(false);
    expect(verdict.reason).toContain("excede la ventana");
  });

  it("retiene noticias de meses atras, el sintoma reportado por el usuario", () => {
    const verdict = checkDraft(
      draft({ sourcePublishedAt: hoursAgo(24 * 200) })
    );
    expect(verdict.verified).toBe(false);
  });

  it("respeta una ventana personalizada mas estrecha", () => {
    const eightHours = draft({ sourcePublishedAt: hoursAgo(8) });
    expect(checkDraft({ ...eightHours, freshnessHours: 24 }).verified).toBe(true);
    expect(checkDraft({ ...eightHours, freshnessHours: 6 }).verified).toBe(false);
  });

  it("usa la ventana por defecto cuando no se especifica", () => {
    const justInside = draft({
      sourcePublishedAt: hoursAgo(FRESHNESS_DEFAULT_HOURS - 1),
    });
    const justOutside = draft({
      sourcePublishedAt: hoursAgo(FRESHNESS_DEFAULT_HOURS + 1),
    });
    expect(checkDraft(justInside).verified).toBe(true);
    expect(checkDraft(justOutside).verified).toBe(false);
  });

  it("no aplica la ventana a notas escritas por un editor", () => {
    expect(
      checkDraft(draft({ sourcePublishedAt: null, authoredByEditor: true }))
        .verified
    ).toBe(true);
    expect(checkDraft(draft({ authoredByEditor: true })).verified).toBe(true);
  });

  it("rechaza una fecha de origen invalida", () => {
    const verdict = checkDraft(draft({ sourcePublishedAt: Number.NaN }));
    expect(verdict.verified).toBe(false);
    expect(verdict.reason).toContain("no es valida");
  });

  it("sigue exigiendo fuente confiable aunque el origen sea fresco", () => {
    const verdict = checkDraft(
      draft({ sourceName: "blogdesconocido.xyz", sourcePublishedAt: hoursAgo(1) })
    );
    expect(verdict.verified).toBe(false);
    expect(verdict.reason).toContain("no esta en la lista");
  });

  it("reporta ambos problemas cuando la nota es vieja y sin fuente", () => {
    const verdict = checkDraft(
      draft({ sourceName: null, sourcePublishedAt: hoursAgo(120) })
    );
    expect(verdict.verified).toBe(false);
    expect(verdict.problems.length).toBeGreaterThanOrEqual(2);
  });
});
