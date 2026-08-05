/**
 * Guards the editorial rule that the notes must be a re-worded version of the
 * source story, not a shorter story of its own. Earlier prompts asked the model
 * to "rewrite from scratch" with "a new angle" and capped the body at 4-6
 * paragraphs, which is exactly what produced terse, unrecognisable notes.
 */
import { describe, expect, it } from "vitest";
import { buildSystemPrompt, buildUserPrompt } from "./newsroom";
import { buildSystem, buildUser } from "./manualWriter";
import type { FeedItem } from "./newsFeeds";

const item = (overrides: Partial<FeedItem> = {}): FeedItem => ({
  title: "Gobierno entrega puente en Limon",
  summary: "Resumen del feed.",
  link: "https://ejemplo.cr/nota",
  publishedAt: Date.now() - 3600000,
  domain: "ejemplo.cr",
  ...overrides,
});

describe("criterios del redactor automatico", () => {
  const system = buildSystemPrompt();

  it("pide seguir el original en el mismo orden y con la misma extension", () => {
    expect(system).toMatch(/MISMO ORDEN/);
    expect(system).toMatch(/MISMA EXTENSION/);
  });

  it("prohibe resumir u omitir parrafos", () => {
    expect(system).toMatch(/PROHIBIDO resumir/);
  });

  it("ya no ordena reescribir desde cero ni cambiar el angulo de entrada", () => {
    expect(system).not.toMatch(/reescribes por completo/i);
    expect(system).not.toMatch(/Cambias el angulo de entrada/);
    expect(system).toMatch(/PROHIBIDO cambiar el angulo de entrada/);
  });

  it("mantiene el cambio de fraseo para no copiar al medio de origen", () => {
    expect(system).toMatch(/cambias es el FRASEO/);
  });

  it("conserva la regla de no inventar hechos", () => {
    expect(system).toMatch(/PROHIBIDO aportar noticias, hechos/);
  });

  it("conserva la prohibicion de enlaces en el cuerpo", () => {
    expect(system).toMatch(/REGLA CRITICA DE ENLACES/);
  });
});

describe("material del redactor automatico", () => {
  it("imprime la nota original completa cuando el item la trae", () => {
    const full = "Primer parrafo del original.\n\nSegundo parrafo del original.";
    const prompt = buildUserPrompt(
      "nacionales",
      "morning",
      2,
      [],
      [Object.assign(item(), { fullText: full })]
    );
    expect(prompt).toContain("Nota original:");
    expect(prompt).toContain("Segundo parrafo del original.");
  });

  it("usa el resumen del feed como respaldo cuando no hay texto completo", () => {
    const prompt = buildUserPrompt(
      "nacionales",
      "morning",
      2,
      [],
      [item({ summary: "Solo el resumen del feed." })]
    );
    expect(prompt).toContain("Resumen: Solo el resumen del feed.");
    expect(prompt).not.toContain("Nota original:");
  });

  it("pide un parrafo por cada parrafo del original", () => {
    const prompt = buildUserPrompt("nacionales", "morning", 2, [], [item()]);
    expect(prompt).toMatch(/un parrafo por cada parrafo del original/);
    expect(prompt).toMatch(/misma extension/);
  });

  it("ya no pide reescribir la informacion desde cero", () => {
    const prompt = buildUserPrompt("nacionales", "morning", 2, [], [item()]);
    expect(prompt).not.toMatch(/desde cero/);
  });

  it("sigue exigiendo declarar el sourceIndex del material", () => {
    const prompt = buildUserPrompt("nacionales", "morning", 2, [], [item()]);
    expect(prompt).toMatch(/sourceIndex/);
  });
});

describe("criterios del redactor manual", () => {
  const system = buildSystem();

  it("declara la regla de fidelidad al original", () => {
    expect(system).toMatch(/REGLA CRITICA DE FIDELIDAD/);
    expect(system).toMatch(/MISMO ORDEN/);
  });

  it("reproduce las citas textuales sin reescribirlas", () => {
    expect(system).toMatch(/una cita no se reescribe/);
  });

  it("ya no manda cambiar el angulo de entrada", () => {
    expect(system).not.toMatch(/cambiando el angulo/);
  });

  it("mantiene la prohibicion de aportar hechos ajenos al material", () => {
    expect(system).toMatch(/PROHIBIDO aportar hechos/);
  });

  it("pasa al modelo una ventana amplia del material del enlace", () => {
    const facts = "x".repeat(20000);
    const prompt = buildUser(
      { headline: "Titular", facts, sourceName: "ejemplo.cr" },
      "nacionales"
    );
    // The old window truncated at 12k, losing the tail of long articles.
    expect(prompt.length).toBeGreaterThan(19000);
    expect(prompt).toContain("siguelo parrafo por parrafo");
  });
});
