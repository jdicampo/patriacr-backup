/**
 * Guards the two rules of the Ronda 19 work:
 *
 *   1. A legible screenshot must be enough to write a note, even when it only
 *      carries a headline and a sentence or two.
 *   2. A cover generated from that screenshot must recreate the scene, never
 *      reproduce the capture — no interface, no faces.
 */

import { describe, expect, it } from "vitest";
import { assessScene, buildScenePrompt } from "./scenePrompt";
import { MIN_UPLOAD_FACTS, briefIsUsable } from "./sourceIngest";

describe("briefIsUsable", () => {
  it("accepts the short brief a social-post screenshot yields", () => {
    // A real case: headline plus one sentence, ~90 characters. Under the old
    // 80-character-plus-readable rule this passed only by luck; the point here
    // is that it must pass deterministically.
    const facts =
      "Un incendio consumio una bodega en Alajuela la noche del martes. Bomberos atendieron el caso.";
    expect(facts.length).toBeGreaterThan(MIN_UPLOAD_FACTS);
    expect(briefIsUsable({ facts, readable: true })).toBe(true);
  });

  it("accepts a headline-only brief above the threshold", () => {
    const facts = "Municipalidad de Cartago cierra el mercado central por plaga.";
    expect(briefIsUsable({ facts, readable: true })).toBe(true);
  });

  it("rejects a brief with almost no facts", () => {
    expect(briefIsUsable({ facts: "Hubo un accidente.", readable: true })).toBe(
      false
    );
  });

  it("rejects an empty brief even when the model says it is readable", () => {
    expect(briefIsUsable({ facts: "   ", readable: true })).toBe(false);
  });

  it("still trusts readable:false when the facts are thin", () => {
    const facts = "Se menciona un cierre de calles en San Jose centro hoy.";
    expect(facts.length).toBeGreaterThan(MIN_UPLOAD_FACTS);
    expect(facts.length).toBeLessThan(MIN_UPLOAD_FACTS * 2);
    expect(briefIsUsable({ facts, readable: false })).toBe(false);
  });

  it("overrides readable:false when the model transcribed plenty anyway", () => {
    // The model hedges on cropped captures while still transcribing correctly.
    // Throwing that away was the reason legible screenshots produced no note.
    const facts =
      "La Municipalidad de Desamparados anuncio el cierre de la ruta 209 entre el lunes y el viernes por trabajos de alcantarillado. El desvio sera por calle Fatima. La obra costara 180 millones de colones y afectara a unas 4000 personas que transitan a diario por ese sector.";
    expect(facts.length).toBeGreaterThan(MIN_UPLOAD_FACTS * 2);
    expect(briefIsUsable({ facts, readable: false })).toBe(true);
  });
});

describe("assessScene", () => {
  it("accepts a real photographic scene", () => {
    const result = assessScene(
      "Una calle inundada de noche, con carros detenidos y agua hasta las llantas, bajo lluvia fuerte."
    );
    expect(result.usable).toBe(true);
    expect(result.cleaned).toContain("calle");
  });

  it("drops the interface clause but keeps the scene", () => {
    const result = assessScene(
      "Se ve la interfaz de Facebook con botones de me gusta. La fotografia muestra una carretera de montaña cubierta de neblina al amanecer."
    );
    expect(result.usable).toBe(true);
    expect(result.cleaned).toContain("carretera");
    expect(result.cleaned.toLowerCase()).not.toContain("me gusta");
  });

  it("rejects a description that is only app chrome", () => {
    const result = assessScene(
      "Pantallazo de la aplicacion de Instagram con la barra de navegacion, el perfil del usuario y los botones de me gusta y comentarios."
    );
    expect(result.usable).toBe(false);
  });

  it("rejects a description too short to recreate", () => {
    expect(assessScene("Una foto.").usable).toBe(false);
    expect(assessScene("").usable).toBe(false);
  });

  it("rejects prose with no concrete place or object", () => {
    const result = assessScene(
      "Se aprecia algo relacionado con el tema de la publicacion, sin mayor detalle apreciable."
    );
    expect(result.usable).toBe(false);
  });
});

describe("buildScenePrompt", () => {
  const prompt = buildScenePrompt(
    "Una calle inundada de noche, con carros detenidos y agua hasta las llantas.",
    "Inundaciones dejan calles intransitables en Limon"
  );

  it("carries the scene into the prompt", () => {
    expect(prompt).toContain("calle inundada");
  });

  it("forbids anything that would make it look like a screenshot", () => {
    const lower = prompt.toLowerCase();
    for (const forbidden of [
      "no phone or computer interface",
      "no social media chrome",
      "no browser bars",
      "no watermarks",
      "no overlaid headlines",
    ]) {
      expect(lower).toContain(forbidden);
    }
    expect(lower).toContain("must not look like a screenshot");
  });

  it("forbids identifiable people", () => {
    const lower = prompt.toLowerCase();
    expect(lower).toContain("no identifiable people");
    expect(lower).toContain("no faces");
  });

  it("falls back to the headline when the scene is unusable", () => {
    const fallback = buildScenePrompt(
      "Barra de navegacion de la aplicacion con botones.",
      "Asamblea aprueba presupuesto"
    );
    expect(fallback).toContain("Asamblea aprueba presupuesto");
    expect(fallback.toLowerCase()).toContain("no identifiable people");
  });
});
