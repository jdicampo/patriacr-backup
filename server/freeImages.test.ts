import { describe, expect, it } from "vitest";
import { looksLikeSamePerson } from "./freeImages";

describe("looksLikeSamePerson", () => {
  it("acepta el articulo cuando el titulo es la persona buscada", () => {
    expect(looksLikeSamePerson("Rodrigo Chaves", "Rodrigo Chaves Robles")).toBe(true);
    expect(looksLikeSamePerson("Keylor Navas", "Keylor Navas")).toBe(true);
  });

  it("rechaza articulos que no son de la persona", () => {
    expect(looksLikeSamePerson("Rodrigo Chaves", "Costa Rica")).toBe(false);
    expect(looksLikeSamePerson("Ariel Robles", "Partido Frente Amplio")).toBe(false);
  });
});

describe("looksLikeSamePerson - rechaza coincidencias sueltas", () => {
  it("rejects an institution that shares a word with the query", () => {
    expect(looksLikeSamePerson("Ariel Robles", "Liga Deportiva Alajuelense")).toBe(false);
    expect(looksLikeSamePerson("Keylor Navas", "Selección de Costa Rica")).toBe(false);
  });

  it("accepts the same person with extra surnames on either side", () => {
    expect(looksLikeSamePerson("Rodrigo Chaves", "Rodrigo Chaves Robles")).toBe(true);
    expect(looksLikeSamePerson("Ariel Robles Barrantes", "Ariel Robles")).toBe(true);
  });

  it("requires at least two matching words so a lone surname is not enough", () => {
    expect(looksLikeSamePerson("Chaves", "Rodrigo Chaves Robles")).toBe(false);
  });
});
