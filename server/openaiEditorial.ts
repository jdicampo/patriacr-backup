import { randomUUID } from "node:crypto";
import { storagePut } from "./storage";
import { validateImagePayload } from "./imageUpload";
import { numbersIn } from "./readability";
import { fetchPage, htmlToText } from "./sourceIngest";
import { dropRelatedRail, trimAtBoundary } from "./feedArticle";

const OPENAI_URL = "https://api.openai.com/v1";
export const OPENAI_TEXT_MODEL = "gpt-5-mini";
export const OPENAI_IMAGE_MODEL = "gpt-image-1";
export const SOCIAL_LINK_CTA = "Ver la nota en el siguiente link:";

export type EditorialFields = {
  title: string;
  description: string;
  body: string;
};

export type VerificationStatus =
  | "verificada_con_fuente"
  | "requiere_revision"
  | "fuente_no_disponible";

export type EditorialImprovement = EditorialFields & {
  /** Explanation for the editor; never shown on the public article. */
  summary: string;
  /** A draft, stored only if the editor accepts it. */
  socialPost: string;
  verificationStatus: VerificationStatus;
  verificationNote: string;
};

type OpenAiFailure = {
  error?: { message?: string; code?: string; type?: string };
};

type OpenAiResponse = {
  status?: string;
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string; refusal?: string }>;
  }>;
};

const EDITORIAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "description",
    "body",
    "summary",
    "verificationStatus",
    "verificationNote",
  ],
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    body: { type: "string" },
    summary: {
      type: "string",
      description:
        "Resumen corto de cambios de estilo. No enumera ni afirma hechos nuevos.",
    },
    verificationStatus: {
      type: "string",
      enum: [
        "verificada_con_fuente",
        "requiere_revision",
        "fuente_no_disponible",
      ],
    },
    verificationNote: {
      type: "string",
      description:
        "Resultado breve del cotejo contra el material fuente disponible, sin afirmar certezas fuera de ese material.",
    },
  },
} as const;

/**
 * The model is a copy editor, not a reporter. It receives both the note and, when
 * reachable, the original source only to contrast it. It may never fill a gap from
 * memory or browse for additional material.
 */
export const editorialSystemPrompt = () =>
  [
    "Eres corrector de estilo de PatriaCR, un medio digital costarricense.",
    "Tu unica fuente de hechos es la nota entregada por el editor y, solo para cotejo, el material de fuente que se incluya. No investigas, no usas memoria, no usas conocimiento previo y no completas vacios.",
    "Mejora solamente claridad, sintaxis, orden de oraciones, puntuacion y lenguaje llano. Conserva el titular, la bajada y el cuerpo como una misma noticia.",
    "PROHIBIDO agregar, quitar o cambiar hechos, cifras, fechas, horas, lugares, cargos, nombres, instituciones, citas, atribuciones, causas, consecuencias o conclusiones.",
    "PROHIBIDO nombrar cualquier empresa, plataforma, red social, medio, producto, país o institución que no aparezca ya escrito en la nota entregada. Si el texto dice 'redes sociales' o 'una plataforma', déjalo así: no lo sustituyas por nombres concretos.",
    "Mantén todas las citas textuales exactamente iguales. Mantén todos los números y cada dato verificable. No resumas ni acortes el cuerpo.",
    "Escribe en español claro de Costa Rica. Usa **doble asterisco** solo para énfasis breve y ## al inicio de una línea aparte para subtítulos cortos dentro del cuerpo cuando mejoren una nota larga; nunca inventes un subtítulo que afirme un hecho nuevo.",
    "No incluyas enlaces, dominios, markdown de enlace, explicaciones sobre IA ni una línea de fuente.",
    `Genera también un post breve para redes basado solo en la nota. El post debe llevar la línea exacta '${SOCIAL_LINK_CTA}' y, únicamente después de ella, entre tres y cinco etiquetas con #. No escribas una URL.`,
    "Si viene MATERIAL DE FUENTE DE CONTRASTE, compáralo contra cada afirmación verificable de la nota. Si una afirmación no aparece o contradice la fuente, responde verificationStatus='requiere_revision', explica el problema en verificationNote, devuelve título, bajada y cuerpo ORIGINALES sin cambios y socialPost vacío. Nunca corrijas hechos por tu cuenta.",
    "Si no viene fuente, responde verificationStatus='fuente_no_disponible', explica que no fue posible cotejar contra el origen y trabaja solo en estilo. Si todo puede cotejarse con la fuente, responde verificationStatus='verificada_con_fuente'.",
    "Si no puedes mejorar sin alterar el contenido, devuelve el texto original sin cambios y explica en summary que no se hicieron cambios.",
  ].join(" ");

export const imagePromptFromArticle = (article: EditorialFields): string =>
  [
    "Crea una fotografía editorial horizontal de contexto para una noticia de PatriaCR.",
    "La imagen debe tomar como única referencia el contenido de la nota incluida abajo, sin añadir hechos ni sugerir eventos que el texto no confirme.",
    "No representes rostros identificables de personas reales, incluso si el artículo nombra a alguien. Si la nota nombra o cita a personas, no muestres personas, rostros, siluetas ni cuerpos: muestra únicamente el contexto, objetos, espacios o una escena documental vacía, porque una cara inventada no representa a la persona real.",
    "No incluyas palabras, rótulos, logotipos, marcas de agua, emblemas, pantallas legibles ni interfaz. No recrees capturas de pantalla. Iluminación natural, encuadre documental sobrio, sin estética de afiche ni ilustración caricaturesca.",
    "Composición 3:2 con espacio visual equilibrado; sin texto incrustado.",
    "",
    `TÍTULO: ${article.title.trim()}`,
    `BAJADA: ${article.description.trim()}`,
    ...(article.body.trim()
      ? ["CUERPO COMPLETO:", article.body.trim()]
      : []),
  ].join("\n");

const keyForGeneratedCover = () => {
  const day = new Date().toISOString().slice(0, 10);
  return `portadas/${day}/openai-${randomUUID()}.jpg`;
};

const key = () => {
  const value = process.env.OPENAI_API_KEY?.trim();
  if (!value) {
    throw new Error("La clave de OpenAI no está configurada en el servidor.");
  }
  return value;
};

const textFromResponse = (response: OpenAiResponse): string => {
  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text;
  }
  return (response.output ?? [])
    .flatMap(item => item.content ?? [])
    .filter(part => part.type === "output_text")
    .map(part => part.text ?? "")
    .join("\n")
    .trim();
};

const openAiError = (status: number, payload: OpenAiFailure): Error => {
  const code = payload.error?.code ?? payload.error?.type ?? "";
  if (/verification|organization/i.test(code)) {
    return new Error(
      "OpenAI requiere verificar la organización antes de usar generación de imágenes. Complete esa verificación en la plataforma de OpenAI e intente de nuevo."
    );
  }
  if (status === 401 || status === 403) {
    return new Error("OpenAI rechazó la credencial configurada.");
  }
  if (status === 429) {
    if (/insufficient_quota|billing|quota/i.test(code) || /quota|billing/i.test(payload.error?.message ?? "")) {
      return new Error(
        "La clave de OpenAI es válida, pero la cuenta no tiene saldo o límite de facturación disponible para esta operación. Revise Billing y Usage limits en la plataforma de OpenAI."
      );
    }
    return new Error("OpenAI alcanzó un límite temporal. Espere un momento e intente de nuevo.");
  }
  return new Error(payload.error?.message || `OpenAI respondió con estado ${status}.`);
};

const postOpenAi = async <T>(path: string, body: unknown): Promise<T> => {
  const response = await fetch(`${OPENAI_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const payload = (await response.json().catch(() => ({}))) as T & OpenAiFailure;
  if (!response.ok) throw openAiError(response.status, payload);
  return payload;
};

const captureAll = (pattern: RegExp, text: string): string[] => {
  const captures: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match[1]?.trim()) captures.push(match[1].trim());
  }
  return captures;
};

const quotedSegments = (text: string): string[] => [
  ...captureAll(/[«“"]([^»”"]{3,})[»”"]/g, text),
  ...captureAll(/'([^']{4,})'/g, text),
];

/** Captures new named entities conservatively so a rewrite cannot slip one in. */
const namedTerms = (text: string): string[] => {
  const phrases = text.match(
    /\b(?:[A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:\s+(?:de|del|la|las|los|y))?\s+){1,3}[A-ZÁÉÍÓÚÜÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+\b/g
  ) ?? [];
  const acronyms = text.match(/\b[A-ZÁÉÍÓÚÜÑ]{2,}(?:\s+[A-ZÁÉÍÓÚÜÑ]{2,})*\b/g) ?? [];
  return [...phrases, ...acronyms].map(value => value.toLocaleLowerCase("es-CR"));
};

export const editorialGuard = (
  original: EditorialFields,
  candidate: EditorialFields
): string | null => {
  const before = `${original.title}\n${original.description}\n${original.body}`;
  const after = `${candidate.title}\n${candidate.description}\n${candidate.body}`;
  const beforeNumbers = numbersIn(before);
  const afterNumbers = numbersIn(after);
  if (
    beforeNumbers.length !== afterNumbers.length ||
    beforeNumbers.some((value, index) => afterNumbers[index] !== value)
  ) {
    return "La propuesta cambió o eliminó una cifra; se conserva el texto original.";
  }
  if (quotedSegments(before).some(quote => !after.includes(quote))) {
    return "La propuesta cambió o eliminó una cita textual; se conserva el texto original.";
  }
  const originalNames = new Set(namedTerms(before));
  const introduced = namedTerms(after).filter(term => !originalNames.has(term));
  if (introduced.length > 0) {
    // Naming the term matters: without it the editor cannot tell an invented
    // entity from a harmless reordering the matcher read as a new phrase.
    return `La propuesta incorporó un nombre o una institución que no está en la nota (${introduced
      .slice(0, 3)
      .join(", ")}); se conserva el texto original.`;
  }
  if (candidate.body.trim().length < original.body.trim().length * 0.9) {
    return "La propuesta acortó demasiado el cuerpo; se conserva el texto original.";
  }
  if (candidate.title.trim().length < 6 || candidate.description.trim().length < 10) {
    return "La propuesta editorial llegó incompleta; se conserva el texto original.";
  }
  return null;
};

export const socialPostGuard = (
  article: EditorialFields,
  socialPost: string
): string | null => {
  const position = socialPost.indexOf(SOCIAL_LINK_CTA);
  if (position < 1 || socialPost.indexOf(SOCIAL_LINK_CTA, position + 1) >= 0) {
    return "El post no contiene la llamada al enlace en el formato acordado.";
  }
  if (/https?:\/\/|www\./i.test(socialPost)) {
    return "El post no debe traer un enlace; el sistema añade el enlace de la nota después.";
  }
  const beforeTags = socialPost.slice(0, position).trim();
  const afterTags = socialPost.slice(position + SOCIAL_LINK_CTA.length).trim();
  // Tags may carry hyphens (#CVE2026-68820) and be separated by newlines, which
  // is how the model actually writes them. Only the count is enforced.
  const tags = afterTags.match(/#[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9_-]+/g) ?? [];
  const withoutTags = afterTags.replace(/#[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9_-]+/g, "").trim();
  if (tags.length < 3 || tags.length > 5 || withoutTags.length > 0) {
    return "El post debe dejar de tres a cinco etiquetas después de la llamada al enlace.";
  }
  const source = `${article.title}\n${article.description}\n${article.body}`;
  const sourceNumbers = new Set(numbersIn(source));
  if (numbersIn(beforeTags).some(value => !sourceNumbers.has(value))) {
    return "El post añadió una cifra que no está en la nota.";
  }
  const sourceNames = new Set(namedTerms(source));
  if (namedTerms(beforeTags).some(name => !sourceNames.has(name))) {
    return "El post añadió una persona o institución que no está en la nota.";
  }
  return null;
};

/**
 * Puts the call to action on its own line before the tags. The model reliably
 * produces the right words but often inline, and the editor asked for the link
 * line to precede the tags, so this is formatting rather than content.
 */
export const normalizeSocialPost = (socialPost: string): string => {
  const clean = socialPost.replace(/\r\n/g, "\n").trim();
  // If the model missed or slightly mistyped the CTA phrase, insert it cleanly before tags
  let position = clean.indexOf(SOCIAL_LINK_CTA);
  let basePost = clean;
  if (position < 0) {
    // Try to find any variation of "Ver la nota" or append it if missing before hashtags
    const tagIndex = clean.search(/#[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9_-]+/);
    if (tagIndex >= 0) {
      const textBefore = clean.slice(0, tagIndex).trim();
      const tagsPart = clean.slice(tagIndex).trim();
      basePost = `${textBefore}\n\n${SOCIAL_LINK_CTA}\n${tagsPart}`;
    } else {
      basePost = `${clean}\n\n${SOCIAL_LINK_CTA}\n#CostaRica #Noticias #Actualidad`;
    }
    position = basePost.indexOf(SOCIAL_LINK_CTA);
  }
  const collapsed = basePost.replace(/\s+/g, " ").trim();
  const finalPos = collapsed.indexOf(SOCIAL_LINK_CTA);
  if (finalPos < 0) return basePost;
  const lead = collapsed.slice(0, finalPos).trim();
  const tail = collapsed.slice(finalPos + SOCIAL_LINK_CTA.length).trim();
  return [lead, SOCIAL_LINK_CTA, tail].filter(Boolean).join("\n");
};

const sourceTextForVerification = async (sourceUrl?: string | null) => {
  if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) return null;
  try {
    const page = await fetchPage(sourceUrl, 12_000);
    if (!page) return null;
    const lines = htmlToText(page.html)
      .split(/\n+/)
      .map(line => line.trim())
      .filter(Boolean);
    const clean = dropRelatedRail(lines).join("\n\n").trim();
    return clean ? trimAtBoundary(clean, 18_000) : null;
  } catch {
    return null;
  }
};

const validStatuses: readonly VerificationStatus[] = [
  "verificada_con_fuente",
  "requiere_revision",
  "fuente_no_disponible",
];

const SOCIAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["socialPost"],
  properties: {
    socialPost: { type: "string" },
  },
} as const;

export async function improveArticleWithOpenAi(
  article: EditorialFields & { sourceUrl?: string | null }
): Promise<EditorialImprovement> {
  const source: EditorialFields = {
    title: article.title.trim(),
    description: article.description.trim(),
    body: article.body.trim(),
  };
  const sourceText = await sourceTextForVerification(article.sourceUrl);
  const response = await postOpenAi<OpenAiResponse>("/responses", {
    model: OPENAI_TEXT_MODEL,
    store: false,
    input: [
      { role: "developer", content: editorialSystemPrompt() },
      {
        role: "user",
        content: [
          "Mejora el título, la bajada y el cuerpo de esta nota en español neutral de Costa Rica. Conserva todos los hechos, cifras y datos sin inventar nada. Mantén términos técnicos en inglés (como zero-day, backdoor) cuando correspondan, pero todo el redactado editorial debe ser en español fluido.",
          `TÍTULO:\n${source.title}`,
          `BAJADA:\n${source.description}`,
          `CUERPO:\n${source.body}`,
          sourceText
            ? `MATERIAL DE FUENTE DE CONTRASTE (úsalo solo para cotejar; no completes la nota con él):\n${sourceText}`
            : "NO HAY MATERIAL DE FUENTE DISPONIBLE PARA EL COTEJO.",
        ].join("\n\n"),
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "patriacr_editorial_polish",
        strict: true,
        schema: EDITORIAL_SCHEMA,
      },
    },
    max_output_tokens: 12_000,
  });
  if (response.status === "incomplete") {
    throw new Error("OpenAI no terminó la revisión. Intente nuevamente.");
  }
  const raw = textFromResponse(response);
  if (!raw) throw new Error("OpenAI no devolvió una propuesta editorial.");

  let parsed: Partial<EditorialImprovement>;
  try {
    parsed = JSON.parse(raw) as Partial<EditorialImprovement>;
  } catch {
    throw new Error("OpenAI devolvió una propuesta que no se pudo leer.");
  }
  const candidate: EditorialFields = {
    title: String(parsed.title ?? "").trim(),
    description: String(parsed.description ?? "").trim(),
    body: String(parsed.body ?? "").trim(),
  };
  const declaredStatus = validStatuses.includes(
    parsed.verificationStatus as VerificationStatus
  )
    ? (parsed.verificationStatus as VerificationStatus)
    : "fuente_no_disponible";
  const verificationStatus: VerificationStatus = sourceText
    ? declaredStatus
    : "fuente_no_disponible";
  const verificationNote = String(parsed.verificationNote ?? "").trim();
  if (verificationStatus === "requiere_revision") {
    throw new Error(
      verificationNote ||
        "La nota requiere revisión: no coincide por completo con el material de origen."
    );
  }
  const problem = editorialGuard(source, candidate);
  if (problem) throw new Error(problem);

  return {
    ...candidate,
    summary: String(parsed.summary ?? "Cambios de claridad y estilo.").trim(),
    socialPost: "",
    verificationStatus,
    verificationNote:
      verificationStatus === "fuente_no_disponible"
        ? "No se pudo descargar una fuente original para el cotejo. La mejora usa únicamente el texto que estaba en el editor."
        : verificationNote || "Cotejada contra el texto disponible de la fuente original.",
  };
}

export async function generateSocialPostWithOpenAi(article: EditorialFields): Promise<string> {
  const source: EditorialFields = {
    title: article.title.trim(),
    description: article.description.trim(),
    body: article.body.trim(),
  };
  const response = await postOpenAi<OpenAiResponse>("/responses", {
    model: OPENAI_TEXT_MODEL,
    store: false,
    input: [
      {
        role: "developer",
        content:
          "Eres redactor de redes sociales de PatriaCR. Genera un post breve en español para redes basado estrictamente en la nota provista. Incluye la línea exacta 'Ver la nota en el siguiente link:' seguida de tres a cinco etiquetas con #. No incluyas URLs ni inventes hechos.",
      },
      {
        role: "user",
        content: [
          `TÍTULO:\n${source.title}`,
          `BAJADA:\n${source.description}`,
          `CUERPO:\n${source.body}`,
        ].join("\n\n"),
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "patriacr_social_post",
        strict: true,
        schema: SOCIAL_SCHEMA,
      },
    },
    max_output_tokens: 2_000,
  });
  const raw = textFromResponse(response);
  if (!raw) throw new Error("OpenAI no devolvió el post para redes.");
  let parsed: { socialPost?: string };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("No se pudo leer la respuesta del post.");
  }
  const socialPost = normalizeSocialPost(String(parsed.socialPost ?? ""));
  const socialProblem = socialPostGuard(source, socialPost);
  if (socialProblem) throw new Error(socialProblem);
  return socialPost;
}

export async function generateCoverWithOpenAi(article: EditorialFields) {
  const result = await postOpenAi<{ data?: Array<{ b64_json?: string }> }>(
    "/images/generations",
    {
      model: OPENAI_IMAGE_MODEL,
      prompt: imagePromptFromArticle(article),
      n: 1,
      size: "1536x1024",
      quality: "medium",
      output_format: "jpeg",
    }
  );
  const base64 = result.data?.[0]?.b64_json;
  if (!base64) throw new Error("OpenAI no devolvió una imagen utilizable.");
  const image = validateImagePayload(base64, "image/jpeg");
  if (!image.ok) throw new Error("OpenAI devolvió una imagen que no se pudo validar.");
  return storagePut(keyForGeneratedCover(), image.bytes, image.type);
}
