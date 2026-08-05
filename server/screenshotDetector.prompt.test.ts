/**
 * Guards the instruction that stops the detector rejecting legitimate photographs.
 *
 * The bug: a real photograph of a server room with monitors was rejected as a screen
 * capture, on the grounds that "the laptop bezel and keyboard are visible" — which
 * is precisely the evidence that it is NOT a capture, since a screenshot cannot
 * contain the device displaying it. That blocked a story from reaching Facebook.
 */
import { describe, expect, it } from "vitest";
import { DETECTOR_SYSTEM, looksLikeScreenshotName } from "./screenshotDetector";

describe("instrucciones del detector de capturas", () => {
  it("declara publicable la foto de un lugar real que incluye pantallas", () => {
    expect(DETECTOR_SYSTEM).toMatch(/sala de servidores/i);
    expect(DETECTOR_SYSTEM).toMatch(/NO es una captura/);
  });

  it("trata el bisel, el teclado y el desenfoque como prueba de fotografía", () => {
    expect(DETECTOR_SYSTEM).toMatch(/bisel/i);
    expect(DETECTOR_SYSTEM).toMatch(/teclado/i);
    expect(DETECTOR_SYSTEM).toMatch(/pruebas de FOTOGRAFIA/i);
  });

  it("mantiene el caso que sí debe rechazarse: la pantalla es el tema", () => {
    expect(DETECTOR_SYSTEM).toMatch(/celular mostrando una conversacion/i);
    expect(DETECTOR_SYSTEM).toMatch(/la nota de otro medio/i);
  });

  it("conserva las señales clásicas de interfaz", () => {
    expect(DETECTOR_SYSTEM).toMatch(/barra de direcciones/i);
    expect(DETECTOR_SYSTEM).toMatch(/botones de me gusta/i);
  });
});

describe("heurística de nombre de archivo", () => {
  it("sigue detectando los nombres que genera el sistema", () => {
    expect(looksLikeScreenshotName("Screenshot 2026-08-04 at 10.31.12.png")).toBe(true);
    expect(looksLikeScreenshotName("captura-de-pantalla.png")).toBe(true);
    expect(looksLikeScreenshotName("pantallazo.jpg")).toBe(true);
  });

  it("no confunde una foto de prensa con una captura", () => {
    expect(looksLikeScreenshotName("rack-servidores-turrialba.jpg")).toBe(false);
    expect(looksLikeScreenshotName("1785953893309_81fa06aa.png")).toBe(false);
  });
});
