import { describe, expect, it } from "vitest";
import {
  fillWithRecentArticles,
  selectAlsoToday,
} from "../shared/homeEditorial";

describe("selección de También hoy", () => {
  it("prioriza el orden reciente y evita repetir la nota principal", () => {
    const latest = [
      { id: 40, title: "Principal" },
      { id: 39, title: "Más reciente" },
      { id: 38, title: "Siguiente" },
      { id: 37, title: "Tercera" },
      { id: 36, title: "Cuarta" },
    ];

    expect(selectAlsoToday(latest, 40)).toEqual([
      { id: 39, title: "Más reciente" },
      { id: 38, title: "Siguiente" },
      { id: 37, title: "Tercera" },
      { id: 36, title: "Cuarta" },
    ]);
  });
});

describe("respaldo de portada", () => {
  it("conserva las novedades y completa los espacios con notas recientes sin repetir", () => {
    const fresh = [{ id: 5 }, { id: 4 }];
    const recent = [{ id: 5 }, { id: 3 }, { id: 2 }, { id: 1 }];

    expect(fillWithRecentArticles(fresh, recent, 4)).toEqual([
      { id: 5 },
      { id: 4 },
      { id: 3 },
      { id: 2 },
    ]);
  });
});
