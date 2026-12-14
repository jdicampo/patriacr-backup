/**
 * Guard that keeps screen captures out of PatriaCR's published covers.
 *
 * The editorial rule behind this file: a screenshot of somebody else's article
 * or of a Facebook post is *evidence* of a source. Publishing it as our own
 * cover photograph would republish another outlet's page furniture — headline,
 * logo, chrome, like buttons — and pass it off as PatriaCR's illustration.
 *
 * Two checks run in order, cheapest first:
 *
 *   1. `looksLikeScreenshotName()` — filename heuristics. Free and instant, and
 *      it catches the common case where the editor uploads the file exactly as
 *      the phone or desktop saved it.
 *   2. `classifyImage()` — one vision-model call that looks at the pixels for
 *      interface elements (address bars, tabs, timestamps, reaction buttons,
 *      dense pasted text).
 *
 * The verdict is deliberately conservative in one direction only: an image is
 * rejected when the model is *confident* it is a capture. A model failure never
 * blocks a legitimate photograph, because a false rejection would stop the
 * editor from working; a false acceptance is caught by the editor's own eyes in
 * the preview.
 */

import { invokeLLM } from "./_core/llm";
import { resolveModelMediaUrl } from "./mediaUrl";

export const DETECTOR_MODEL = "gpt-5.4-mini";

export type ScreenshotVerdict = {
  /** true when the image must not be published as a cover. */
  isScreenshot: boolean;
  /** Model confidence 0-100 that the image is a capture. */
  confidence: number;
  /** Short Spanish explanation shown to the editor. */
  reason: string;
  /** How the verdict was reached, for the audit trail. */
  via: "filename" | "vision" | "unavailable";
};

/**
 * Filename patterns produced by the operating systems and phones editors use.
 * Matching one is enough on its own: nobody names a press photograph
 * "Screenshot 2026-08-04 at 10.31.12.png".
 */
const SCREENSHOT_NAME_PATTERNS: RegExp[] = [
  /screen[\s._-]?shot/i,
  /\bscreenshot\b/i,
  /captura[\s._-]?(de[\s._-]?)?pantalla/i,
  /\bpantallazo\b/i,
  /\bscreen[\s._-]?capture/i,
  /\bscrnshot\b/i,
  /\bsnip(?:ped|)[\s._-]?image\b/i,
  /\bimagen[\s._-]?pegada\b/i,
];

export const looksLikeScreenshotName = (name: string | undefined): boolean => {
  if (!name) return false;
  const bare = decodeURIComponent(name).replace(/\\/g, "/").split("/").pop() ?? "";
  return SCREENSHOT_NAME_PATTERNS.some(pattern => pattern.test(bare));
};

const VISION_SCHEMA = {
  name: "screenshot_check",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["isCapture", "confidence", "signals", "reason"],
    properties: {
      isCapture: {
        type: "boolean",
        description:
          "true si la imagen es una captura de pantalla, foto de una pantalla, o recorte de una pagina web o red social. false si es una fotografia, ilustracion o grafico independiente.",
      },
      confidence: {
        type: "integer",
        minimum: 0,
        maximum: 100,
        description: "Confianza de 0 a 100 en que la imagen es una captura.",
      },
      signals: {
        type: "array",
        maxItems: 6,
        items: { type: "string" },
        description:
          "Elementos concretos de interfaz que se observan: barra de direcciones, pestañas del navegador, boton de me gusta, contador de comentarios, encabezado de un medio, bloque de texto pegado, hora y bateria del telefono, etc.",
      },
      reason: {
        type: "string",
        description:
          "Explicacion breve en español, maximo 200 caracteres, de por que si o por que no es una captura.",
      },
    },
  },
} as const;

export const DETECTOR_SYSTEM = [
  "Eres un verificador de imagenes de una redaccion.",
  "Tu unica tarea es decidir si la imagen que recibes es una CAPTURA DE PANTALLA (o la foto de una pantalla) en lugar de una fotografia o ilustracion publicable.",
  "Señales de captura: barra de direcciones o de busqueda, pestañas del navegador, barra de estado del telefono con hora y bateria, botones de me gusta, compartir o comentar, encabezados o logos de otro medio, bloques densos de texto plano, marcos de ventana, cursores, barras de desplazamiento.",
  "Una fotografia periodistica normal, un retrato, un plano de un lugar, un grafico limpio o una ilustracion NO son capturas.",
  "IMPORTANTE: una fotografia tomada en un lugar real donde ADEMAS aparece una pantalla NO es una captura. Ejemplos publicables: una sala de servidores con monitores encendidos, un escritorio con una portatil abierta, una persona frente a su computadora, un centro de control con tableros.",
  "La prueba es esta: si la imagen fuera un archivo generado por el sistema al capturar la pantalla, ocuparia todo el encuadre con la interfaz, sin profundidad ni entorno. Si en cambio se ve el mundo alrededor de la pantalla (mobiliario, cables, manos, iluminacion de la sala, desenfoque de fondo, perspectiva en angulo), es una fotografia.",
  "El marco o bisel del equipo, el teclado visible, el reflejo en la pantalla y el desenfoque del fondo son pruebas de FOTOGRAFIA, no de captura: una captura real no incluye el aparato que la muestra.",
  "Solo trata como captura la foto de una pantalla cuando el contenido de esa pantalla sea el tema de la imagen y sea legible: por ejemplo la foto de un celular mostrando una conversacion, o de un monitor mostrando la nota de otro medio.",
  "Responde solo con el JSON solicitado.",
].join(" ");

const textOf = (result: Awaited<ReturnType<typeof invokeLLM>>): string => {
  const content = result.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map(part => (part.type === "text" ? part.text : "")).join("\n");
  }
  return "";
};

/** Confidence at or above this level blocks publication. */
export const REJECT_THRESHOLD = 70;

/**
 * Decides whether `imageUrl` may be published as a cover.
 *
 * `fileName` is optional; when the caller still has the original upload name it
 * short-circuits the model call entirely.
 */
export async function inspectPublishableImage(
  imageUrl: string,
  fileName?: string
): Promise<ScreenshotVerdict> {
  if (looksLikeScreenshotName(fileName)) {
    return {
      isScreenshot: true,
      confidence: 100,
      reason:
        "El nombre del archivo indica que es una captura de pantalla. Las capturas solo se usan como fuente, nunca como portada.",
      via: "filename",
    };
  }

  try {
    // Storage paths are site-relative, and the provider fetches the image from
    // its own network: without a signed absolute URL the read comes back empty
    // and every image would look "unverifiable".
    const absolute = await resolveModelMediaUrl(imageUrl);
    if (!absolute) {
      throw new Error(
        `No se pudo preparar la imagen para su revision (${imageUrl.slice(0, 80)}).`
      );
    }

    const result = await invokeLLM({
      model: DETECTOR_MODEL,
      messages: [
        { role: "system", content: DETECTOR_SYSTEM },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "¿Esta imagen es una captura de pantalla o una imagen publicable?",
            },
            { type: "image_url", image_url: { url: absolute, detail: "low" } },
          ],
        },
      ],
      responseFormat: {
        type: "json_schema",
        json_schema: VISION_SCHEMA as never,
      },
      maxTokens: 1200,
    });

    const raw = textOf(result)
      .trim()
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();

    if (raw.length === 0) {
      throw new Error(
        "La revision visual no devolvio contenido; la imagen no llego al detector."
      );
    }

    const parsed = JSON.parse(raw) as {
      isCapture?: boolean;
      confidence?: number;
      signals?: string[];
      reason?: string;
    };

    const confidence = Math.min(
      100,
      Math.max(0, Number(parsed.confidence ?? 0) || 0)
    );
    const isScreenshot = parsed.isCapture === true && confidence >= REJECT_THRESHOLD;
    const signals = Array.isArray(parsed.signals) ? parsed.signals.slice(0, 4) : [];

    return {
      isScreenshot,
      confidence,
      reason: isScreenshot
        ? [
            "La imagen parece una captura de pantalla y no puede publicarse como portada.",
            signals.length > 0 ? `Se detecto: ${signals.join(", ")}.` : "",
            parsed.reason ? parsed.reason.slice(0, 200) : "",
          ]
            .filter(Boolean)
            .join(" ")
        : (parsed.reason ?? "La imagen no presenta elementos de interfaz.").slice(
            0,
            200
          ),
      via: "vision",
    };
  } catch (error) {
    // A detector outage must not stop the newsroom. The editor still sees the
    // preview and remains the final gate.
    console.error(
      "[screenshot] Revision visual no disponible:",
      error instanceof Error ? error.message : error
    );
    return {
      isScreenshot: false,
      confidence: 0,
      reason:
        "No se pudo revisar la imagen automaticamente. Confirme usted que no es una captura de pantalla antes de publicar.",
      via: "unavailable",
    };
  }
}
