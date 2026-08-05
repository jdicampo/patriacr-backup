/**
 * The caption is the only piece of PatriaCR most people on Facebook ever read,
 * so these tests lock the two things that matter editorially: the text never
 * turns into clickbait artefacts, and distribution never depends on the model
 * being available.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const invokeLLM = vi.fn();
vi.mock("./_core/llm", () => ({
  invokeLLM: (...args: unknown[]) => invokeLLM(...args),
}));

import {
  COMMENT_CTA,
  HOOK_MAX_CHARS,
  assembleCaption,
  buildFallbackHook,
  buildHashtags,
  cleanHookText,
  generateCaption,
} from "./socialHook";

const modelReply = (text: string) => ({
  choices: [{ message: { content: text } }],
});

describe("cleanHookText", () => {
  it("quita las comillas con que el modelo suele envolver el texto", () => {
    expect(cleanHookText('"El dólar cierra a ¢445 en ventanilla"')).toBe(
      "El dólar cierra a ¢445 en ventanilla"
    );
    expect(cleanHookText("“Sesión municipal se suspende”")).toBe(
      "Sesión municipal se suspende"
    );
  });

  it("elimina la etiqueta que el modelo agrega al inicio", () => {
    expect(cleanHookText("Titular: Caen las tasas de interés")).toBe(
      "Caen las tasas de interés"
    );
    expect(cleanHookText("gancho : Nuevo puente en Limón")).toBe(
      "Nuevo puente en Limón"
    );
  });

  it("borra los puntos suspensivos que finge suspenso", () => {
    expect(cleanHookText("Esto es lo que decidió la Sala IV...")).toBe(
      "Esto es lo que decidió la Sala IV"
    );
  });

  it("junta los espacios y saltos de línea sobrantes", () => {
    expect(cleanHookText("  Dos   líneas \n\n  sueltas  ")).toBe(
      "Dos líneas sueltas"
    );
  });

  it("recorta en el punto final más cercano cuando excede el máximo", () => {
    const primera = "A".repeat(300);
    const segunda = "B".repeat(200);
    const resultado = cleanHookText(`${primera}. ${segunda}.`);
    expect(resultado.length).toBeLessThanOrEqual(HOOK_MAX_CHARS);
    expect(resultado).toBe(`${primera}.`);
  });

  it("cierra con punto cuando no hay un corte de oración utilizable", () => {
    const resultado = cleanHookText("C".repeat(600));
    expect(resultado.length).toBeLessThanOrEqual(HOOK_MAX_CHARS + 1);
    expect(resultado.endsWith(".")).toBe(true);
  });
});

describe("buildHashtags", () => {
  it("agrega la etiqueta de la sección a las dos etiquetas base", () => {
    expect(buildHashtags("sucesos")).toBe("#CostaRica #PatriaCR #Sucesos");
  });

  it("se queda con las etiquetas base cuando la sección no tiene una propia", () => {
    expect(buildHashtags("seccion-inventada")).toBe("#CostaRica #PatriaCR");
  });
});

describe("assembleCaption", () => {
  it("invita al primer comentario cuando el enlace va ahí", () => {
    const caption = assembleCaption({
      hook: "El Banco Central mantiene la tasa de política monetaria",
      section: "negocios",
      linkInComment: true,
    });
    const bloques = caption.split("\n\n");
    expect(bloques[0]).toBe(
      "El Banco Central mantiene la tasa de política monetaria"
    );
    expect(bloques[1]).toBe(COMMENT_CTA);
    expect(bloques[2]).toBe("#CostaRica #PatriaCR #Negocios");
  });

  it("omite la invitación cuando el enlace no va en el comentario", () => {
    const caption = assembleCaption({
      hook: "Tránsito cierra la ruta 32 por derrumbe",
      section: "nacionales",
      linkInComment: false,
    });
    expect(caption).not.toContain(COMMENT_CTA);
    expect(caption.endsWith("#CostaRica #PatriaCR #Nacionales")).toBe(true);
  });

  it("nunca escribe enlaces en el texto de la publicación", () => {
    const caption = assembleCaption({
      hook: "Municipalidad aprueba el presupuesto extraordinario",
      section: "politica",
      linkInComment: true,
    });
    expect(caption).not.toMatch(/https?:\/\//);
  });
});

describe("buildFallbackHook", () => {
  it("suma la primera oración del resumen cuando aporta algo nuevo", () => {
    const hook = buildFallbackHook({
      title: "Sala IV rechaza el recurso contra la ley de pesca",
      description:
        "La resolución se conoció este lunes y deja en firme la norma. El recurso lo habían presentado tres diputados.",
      section: "politica",
      linkInComment: true,
    });
    expect(hook).toBe(
      "Sala IV rechaza el recurso contra la ley de pesca\n\nLa resolución se conoció este lunes y deja en firme la norma."
    );
  });

  it("se queda solo con el titular cuando el resumen lo repite", () => {
    const title = "Cierran temporalmente el Parque Nacional Manuel Antonio";
    expect(
      buildFallbackHook({
        title,
        description: title,
        section: "nacionales",
        linkInComment: true,
      })
    ).toBe(title);
  });

  it("se queda solo con el titular cuando el resumen es demasiado corto", () => {
    expect(
      buildFallbackHook({
        title: "Alajuela gana el clásico",
        description: "Fue 2-1.",
        section: "deportes",
        linkInComment: true,
      })
    ).toBe("Alajuela gana el clásico");
  });
});

describe("generateCaption", () => {
  const input = {
    title: "Banco Central proyecta una inflación del 2% para el 2027",
    description:
      "El informe de política monetaria estima que la inflación se mantendrá dentro del rango meta durante el próximo año. La entidad no anticipa cambios en la tasa.",
    section: "negocios",
    linkInComment: true,
  };

  beforeEach(() => {
    invokeLLM.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("usa el texto del modelo y le agrega el llamado y las etiquetas", async () => {
    invokeLLM.mockResolvedValue(
      modelReply(
        '"La inflación se mantendría en el rango meta todo el 2027, según el Banco Central."'
      )
    );
    const { caption, usedModel } = await generateCaption(input);
    expect(usedModel).toBe(true);
    expect(caption.split("\n\n")[0]).toBe(
      "La inflación se mantendría en el rango meta todo el 2027, según el Banco Central."
    );
    expect(caption).toContain(COMMENT_CTA);
    expect(caption).toContain("#Negocios");
  });

  it("cae al respaldo cuando el modelo falla, sin frenar la publicación", async () => {
    invokeLLM.mockRejectedValue(new Error("502 del proveedor"));
    const { caption, usedModel } = await generateCaption(input);
    expect(usedModel).toBe(false);
    expect(caption).toContain(input.title);
    expect(caption).toContain(COMMENT_CTA);
  });

  it("cae al respaldo cuando el modelo devuelve algo demasiado corto", async () => {
    invokeLLM.mockResolvedValue(modelReply("No puedo."));
    const { caption, usedModel } = await generateCaption(input);
    expect(usedModel).toBe(false);
    expect(caption).toContain(input.title);
  });

  it("junta las partes cuando el modelo responde en bloques de texto", async () => {
    invokeLLM.mockResolvedValue({
      choices: [
        {
          message: {
            content: [
              { text: "El Banco Central no prevé cambios en la tasa" },
              { text: "de política monetaria durante el próximo año." },
            ],
          },
        },
      ],
    });
    const { caption, usedModel } = await generateCaption(input);
    expect(usedModel).toBe(true);
    expect(caption.split("\n\n")[0]).toBe(
      "El Banco Central no prevé cambios en la tasa de política monetaria durante el próximo año."
    );
  });

  it("respeta el máximo de caracteres del gancho", async () => {
    invokeLLM.mockResolvedValue(modelReply("D".repeat(900)));
    const { caption } = await generateCaption(input);
    const hook = caption.split("\n\n")[0];
    expect(hook.length).toBeLessThanOrEqual(HOOK_MAX_CHARS + 1);
  });
});
