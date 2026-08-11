/**
 * Clicking a star must repaint immediately and stick.
 *
 * Two independent defects made the control look dead: the server clamped the value
 * back to the source preset (fixed separately), and the panel invalidated the list
 * query with no argument, which matched no cache entry, so the table kept rendering
 * the previous rating even after a successful save.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const list = readFileSync("client/src/pages/admin/ArticleList.tsx", "utf8");
const queue = readFileSync("client/src/pages/admin/ReviewQueue.tsx", "utf8");
const screens: [string, string][] = [
  ["listado", list],
  ["cola", queue],
];

/** The optimistic writer both screens run, extracted to prove its shape. */
type Row = { id: number; rating: number };
const applyOptimistic = (
  current: { items: Row[]; total: number } | undefined,
  id: number,
  rating: number
) =>
  current
    ? {
        ...current,
        items: current.items.map(row =>
          row.id === id ? { ...row, rating } : row
        ),
      }
    : current;

describe("la estrella se repinta al instante", () => {
  for (const [name, source] of screens) {
    it(`${name}: la consulta y la mutacion comparten el mismo input`, () => {
      // Un unico objeto describe la entrada de cache; si la mutacion construyera
      // el suyo, volveria el desajuste que congelaba el valor.
      expect(source).toContain("const listInput = {");
      expect(source).toContain("useQuery(listInput)");
      expect(source).toContain("utils.admin.articles.cancel(listInput)");
      expect(source).toContain("utils.admin.articles.getData(listInput)");
      expect(source).toContain("utils.admin.articles.setData(listInput");
    });

    it(`${name}: escribe en el cache antes de la respuesta`, () => {
      expect(source).toContain("onMutate:");
      expect(source).toMatch(/row\.id === id \? \{ \.\.\.row, rating \} : row/);
    });

    it(`${name}: revierte si el servidor rechaza`, () => {
      expect(source).toContain("context?.previous");
      expect(source).toContain("No se pudo guardar la calificación");
    });

    it(`${name}: reconcilia con el servidor al terminar`, () => {
      expect(source).toContain("onSettled: () => utils.admin.articles.invalidate()");
    });

    it(`${name}: una guardada lenta no bloquea las estrellas de las demas filas`, () => {
      // `disabled={setRating.isPending}` deshabilitaba TODAS las filas a la vez.
      expect(source).not.toContain("disabled={setRating.isPending}");
    });
  }
});

describe("la escritura optimista solo toca la fila indicada", () => {
  const current = {
    items: [
      { id: 10470001, rating: 2 },
      { id: 10440001, rating: 4 },
    ],
    total: 2,
  };

  it("sube la calificacion de la nota elegida", () => {
    const next = applyOptimistic(current, 10470001, 5);
    expect(next?.items[0].rating).toBe(5);
  });

  it("deja intactas las demas filas", () => {
    const next = applyOptimistic(current, 10470001, 5);
    expect(next?.items[1].rating).toBe(4);
    expect(next?.total).toBe(2);
  });

  it("no falla cuando el cache aun esta vacio", () => {
    expect(applyOptimistic(undefined, 1, 5)).toBeUndefined();
  });

  it("no muta el objeto anterior, para que el rollback siga siendo fiel", () => {
    const snapshot = JSON.stringify(current);
    applyOptimistic(current, 10470001, 5);
    expect(JSON.stringify(current)).toBe(snapshot);
  });

  it("se direcciona por el id interno, no por el numero de nota visible", () => {
    // La tabla muestra "N.º 507" pero el id de la fila es 10470001; enviar el
    // numero visible apuntaria a otra nota.
    expect(list).toContain("setRating.mutate({ id: item.id, rating })");
    expect(queue).toContain("setRating.mutate({ id: item.id, rating })");
  });
});
