/**
 * Turns the scene described in a source screenshot into a cover-image prompt.
 *
 * The point is to publish an image that looks like the moment the source showed
 * — same kind of place, same time of day, same weather — without ever
 * reproducing the capture. Two hard rules survive from the screenshot policy:
 *
 *   1. No interface. A cover must never carry app chrome, timestamps, like
 *      counters, browser bars or watermarks: that is what makes an image read as
 *      a screenshot rather than as reporting.
 *   2. No identifiable people. We recreate a scene, not a person. Recreating a
 *      recognisable face from someone else's photograph would be both a
 *      likeness problem and a subtle form of copying.
 */

/** Words that mean the model was describing the app, not the world. */
const INTERFACE_TERMS = [
  "screenshot",
  "captura",
  "pantallazo",
  "pantalla",
  "interfaz",
  "interface",
  "boton",
  "botón",
  "button",
  "barra de",
  "navegador",
  "browser",
  "facebook",
  "instagram",
  "twitter",
  "whatsapp",
  "tiktok",
  "youtube",
  "perfil de usuario",
  "me gusta",
  "like",
  "comentarios",
  "watermark",
  "marca de agua",
  "logo",
  "titular sobreimpreso",
];

/** Words that indicate a real photographic scene worth recreating. */
const SCENE_TERMS = [
  "calle",
  "carretera",
  "ruta",
  "avenida",
  "edificio",
  "casa",
  "vivienda",
  "hospital",
  "escuela",
  "colegio",
  "estadio",
  "cancha",
  "playa",
  "mar",
  "rio",
  "río",
  "puente",
  "montaña",
  "volcan",
  "volcán",
  "bosque",
  "parque",
  "plaza",
  "mercado",
  "oficina",
  "sala",
  "tribunal",
  "asamblea",
  "aeropuerto",
  "puerto",
  "vehiculo",
  "vehículo",
  "carro",
  "auto",
  "camion",
  "camión",
  "bus",
  "moto",
  "ambulancia",
  "patrulla",
  "bomberos",
  "policia",
  "policía",
  "incendio",
  "humo",
  "lluvia",
  "inundacion",
  "inundación",
  "noche",
  "dia",
  "día",
  "tarde",
  "madrugada",
  "multitud",
  "manifestacion",
  "manifestación",
  "fila",
  "conferencia",
  "exterior",
  "interior",
];

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export type SceneAssessment = {
  /** Whether the description is usable as a basis for a cover image. */
  usable: boolean;
  /** Why, in Spanish, for the editor. */
  reason: string;
  /** The description with interface sentences dropped. */
  cleaned: string;
};

/**
 * Decides whether a scene description is about the world or about the app.
 *
 * Sentence-level filtering rather than whole-text rejection: models routinely
 * mix one clause of interface detail into an otherwise good description ("post
 * de Facebook que muestra una calle inundada de noche"), and throwing that away
 * would lose a perfectly usable scene.
 */
export const assessScene = (raw: string): SceneAssessment => {
  const text = (raw ?? "").trim();
  if (text.length < 20) {
    return {
      usable: false,
      reason:
        "El material no aportaba una escena fotografica reconocible que se pueda recrear.",
      cleaned: "",
    };
  }

  const sentences = text
    .split(/(?<=[.;])\s+|\n+/)
    .map(part => part.trim())
    .filter(part => part.length > 0);

  const kept = sentences.filter(sentence => {
    const flat = normalize(sentence);
    const interfaceHits = INTERFACE_TERMS.filter(term =>
      flat.includes(normalize(term))
    ).length;
    if (interfaceHits === 0) return true;
    // A clause may name the platform and still describe the world. Keep it only
    // when the scene vocabulary clearly outweighs the interface vocabulary.
    const sceneHits = SCENE_TERMS.filter(term =>
      flat.includes(normalize(term))
    ).length;
    return sceneHits > interfaceHits;
  });

  const cleaned = kept.join(" ").replace(/\s{2,}/g, " ").trim();

  if (cleaned.length < 20) {
    return {
      usable: false,
      reason:
        "La descripcion del pantallazo solo hablaba de la aplicacion (barras, botones, perfil), no de una escena real.",
      cleaned: "",
    };
  }

  const flatCleaned = normalize(cleaned);
  const hasScene = SCENE_TERMS.some(term =>
    flatCleaned.includes(normalize(term))
  );
  if (!hasScene) {
    return {
      usable: false,
      reason:
        "La descripcion no identifica un lugar ni elementos concretos que permitan recrear la escena.",
      cleaned,
    };
  }

  return {
    usable: true,
    reason: "Escena aprovechable para generar la portada.",
    cleaned: cleaned.slice(0, 900),
  };
};

/**
 * Builds the prompt for a cover that recreates the scene.
 *
 * Written in English because that is what the image models were trained on, and
 * phrased as an original photograph so nothing about the output invites a copy
 * of the source capture.
 */
export const buildScenePrompt = (scene: string, title: string): string => {
  const assessment = assessScene(scene);
  const base = assessment.usable ? assessment.cleaned : "";

  return [
    "Original editorial photograph, shot on location, recreating the following scene as described by a reporter:",
    base || `the setting of this news story: ${title}`,
    "Render it as a fresh photograph taken by a press photographer at that place.",
    "It must NOT look like a screenshot or a reproduction of another image:",
    "no phone or computer interface, no social media chrome, no browser bars, no like or comment counters,",
    "no timestamps, no overlaid headlines, no captions, no subtitles, no watermarks, no logos, no readable signage of any kind.",
    "No identifiable people: no faces, no portraits, no close-ups of human features — only places, objects, environments,",
    "or distant anonymous silhouettes seen from behind.",
    "Natural lighting, realistic depth of field, documentary framing, 16:9 composition.",
  ]
    .filter(Boolean)
    .join(" ");
};
