import { describe, expect, it } from "vitest";
import { selectAlsoToday } from "../shared/homeEditorial";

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
