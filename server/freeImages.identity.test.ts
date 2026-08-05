/**
 * Guards the identity check that keeps a namesake off the front page. A story
 * about magistrate Fernando Cruz Castro was published with a photograph of an
 * American baseball player of the same name, because matching the name and
 * being a real person was all the code asked for.
 */
import { describe, expect, it } from "vitest";
import {
  contextTerms,
  leadDescribesAHuman,
  leadMatchesStory,
  MIN_CONTEXT_HITS,
} from "./freeImages";
import { promptExcludesPeople } from "./newsroom";

const CRUZ_STORY =
  "Magistrado Cruz: no he sabido que los jueces den un golpe de Estado. " +
  "El magistrado de la Sala Constitucional de Costa Rica, Fernando Cruz Castro, " +
  "respondio a las acusaciones del Poder Ejecutivo contra el Poder Judicial.";

const MAGISTRATE_LEAD =
  "Fernando Cruz Castro (San José, 1949) es un juez y magistrado costarricense, " +
  "presidente de la Sala Constitucional de la Corte Suprema de Justicia de Costa Rica.";

const SCULPTOR_LEAD =
  "Fernando Cruz Solís (Sevilla, 1923 - Manzanares el Real, 2003), fue un escultor " +
  "figurativo español.";

const BALLPLAYER_LEAD =
  "Fernando Cruz (born 1985) is a Mexican professional baseball pitcher for the " +
  "New York Yankees of Major League Baseball.";

describe("leadMatchesStory", () => {
  const terms = contextTerms(CRUZ_STORY);

  it("acepta la biografia que comparte pais e institucion con la nota", () => {
    expect(leadMatchesStory(MAGISTRATE_LEAD, terms, "Fernando Cruz")).toBe(true);
  });

  it("rechaza al homonimo escultor espanol", () => {
    expect(leadMatchesStory(SCULPTOR_LEAD, terms, "Fernando Cruz")).toBe(false);
  });

  it("rechaza al homonimo beisbolista", () => {
    expect(leadMatchesStory(BALLPLAYER_LEAD, terms, "Fernando Cruz")).toBe(
      false
    );
  });

  it("no cuenta el propio nombre como evidencia", () => {
    // Without excluding the name, "fernando" + "cruz" alone would reach the
    // threshold and any namesake would pass.
    const soloNombre = "Fernando Cruz es una persona.";
    expect(leadMatchesStory(soloNombre, terms, "Fernando Cruz")).toBe(false);
  });

  it("exige al menos dos coincidencias significativas", () => {
    expect(MIN_CONTEXT_HITS).toBe(2);
    const unaSola = "Es un abogado nacido en Costa.";
    expect(leadMatchesStory(unaSola, terms, "Fernando Cruz")).toBe(false);
  });

  it("ignora palabras vacias frecuentes al comparar", () => {
    const relleno =
      "Esta persona tambien fue parte de un caso donde dijo que sobre esto no hay mas.";
    expect(leadMatchesStory(relleno, terms, "Fernando Cruz")).toBe(false);
  });
});

describe("contextTerms", () => {
  it("descarta palabras cortas y stopwords", () => {
    const terms = contextTerms("El caso de los jueces con la Sala");
    expect(terms.has("jueces")).toBe(true);
    expect(terms.has("sala")).toBe(true);
    expect(terms.has("caso")).toBe(false);
    expect(terms.has("con")).toBe(false);
  });

  it("normaliza acentos para que coincidan las variantes", () => {
    expect(contextTerms("Constitucional República").has("republica")).toBe(true);
  });

  it("devuelve un conjunto vacio para texto sin contenido", () => {
    expect(contextTerms("").size).toBe(0);
  });
});

describe("leadDescribesAHuman", () => {
  it("reconoce una biografia con cargo", () => {
    expect(leadDescribesAHuman(MAGISTRATE_LEAD)).toBe(true);
  });

  it("rechaza una institucion", () => {
    expect(
      leadDescribesAHuman(
        "El Instituto Nacional de Aprendizaje es una institucion costarricense de formacion tecnica."
      )
    ).toBe(false);
  });

  it("rechaza texto vacio", () => {
    expect(leadDescribesAHuman("")).toBe(false);
  });
});

describe("promptExcludesPeople", () => {
  it("detecta el pedido de escena sin personas del caso del INA", () => {
    expect(
      promptExcludesPeople(
        "Editorial photo of a government office desk with stacked legal files, printed official memos, no people in frame."
      )
    ).toBe(true);
  });

  it("detecta la variante en espanol", () => {
    expect(promptExcludesPeople("Fachada institucional, sin personas.")).toBe(
      true
    );
  });

  it("detecta la prohibicion de rostros", () => {
    expect(promptExcludesPeople("Wide shot of the plaza, no faces.")).toBe(true);
  });

  it("no se activa con un prompt que si admite personas", () => {
    expect(
      promptExcludesPeople("Portrait of the minister during a press conference.")
    ).toBe(false);
  });

  it("no se activa sin prompt", () => {
    expect(promptExcludesPeople(undefined)).toBe(false);
  });
});
