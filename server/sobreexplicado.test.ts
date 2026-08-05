import { describe, expect, it } from "vitest";
import { stripNeedlessExplanations } from "./needlessExplanations";

describe("stripNeedlessExplanations", () => {
  it("quita la explicacion de 'penal' en una nota deportiva", () => {
    const bad =
      "al ejecutar con éxito el penal, el tiro desde un punto frente al arco, en el minuto 90.";
    const fixed = stripNeedlessExplanations(bad);
    expect(fixed).toContain("el penal, en el minuto 90");
    expect(fixed).not.toContain("tiro desde un punto");
  });

  it("quita la explicacion de 'deuda'", () => {
    const bad =
      "hasta US$15.000 millones en deuda, el dinero prestado que hay que devolver con intereses, vinculada al proyecto.";
    const fixed = stripNeedlessExplanations(bad);
    expect(fixed).toContain("en deuda, vinculada al proyecto");
    expect(fixed).not.toContain("dinero prestado");
  });

  it("quita la explicacion de 'centro de datos'", () => {
    const bad =
      "el centro de datos de Anthropic, el edificio con muchos servidores que procesa la informacion, abrira este ano.";
    expect(stripNeedlessExplanations(bad)).not.toContain("edificio con muchos servidores");
  });

  it("conserva la explicacion de un termino que si es jerga", () => {
    const good =
      "solicitó el sobreseimiento definitivo, es decir, el cierre del caso sin llegar a juicio, en la causa.";
    expect(stripNeedlessExplanations(good)).toBe(good);
  });

  it("no toca una coma corriente despues de la palabra", () => {
    const fine = "Cobró el penal, y luego celebró con la afición.";
    expect(stripNeedlessExplanations(fine)).toBe(fine);
  });

  it("conserva las cifras al limpiar", () => {
    const bad =
      "colocó US$1.500 millones en bonos, los títulos que se venden a inversionistas, durante 2026.";
    const fixed = stripNeedlessExplanations(bad);
    expect(fixed).toContain("US$1.500");
    expect(fixed).toContain("2026");
  });
});
