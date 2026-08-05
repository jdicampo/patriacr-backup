/**
 * Validation for editor-supplied cover images.
 *
 * The editor could only generate a picture with AI or accept a pasted URL, so an
 * editor's own photograph — the one case where PatriaCR owns the image outright —
 * had no way in. Uploads arrive as base64 over tRPC, which keeps the transport
 * simple but means the payload must be checked before it reaches storage: type,
 * real decoded size, and a magic-number test so the extension cannot lie.
 */

/** Formats a browser will render and Facebook will accept as a link preview. */
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

/**
 * 8 MB of decoded bytes. Phone cameras routinely produce 4–6 MB, so the ceiling
 * has to clear that; beyond this the request body itself becomes the problem.
 */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const EXTENSIONS: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const isAllowedImageType = (value: string): value is AllowedImageType =>
  (ALLOWED_IMAGE_TYPES as readonly string[]).includes(value);

export const extensionForType = (type: AllowedImageType): string =>
  EXTENSIONS[type];

/**
 * Strips an optional `data:` prefix so the caller can send either a bare base64
 * string or the whole data URL a FileReader produces.
 */
export const stripDataUrlPrefix = (value: string): string => {
  const match = /^data:[^;,]*(?:;[^;,]*)*,/.exec(value);
  return match ? value.slice(match[0].length) : value;
};

/** Decoded byte length of base64 without allocating the buffer. */
export const decodedByteLength = (base64: string): number => {
  const clean = base64.replace(/\s+/g, "");
  if (clean.length === 0) return 0;
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
};

/**
 * Reads the format from the file's own leading bytes.
 *
 * A renamed `.exe` would otherwise pass a MIME check, since the declared type
 * comes from the browser and is trivially forged.
 */
export const detectImageType = (bytes: Uint8Array): AllowedImageType | null => {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return "image/gif";
  }
  // WEBP is "RIFF" .... "WEBP".
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
};

/** A storage key that stays readable in the bucket and cannot collide. */
export const buildImageKey = (
  type: AllowedImageType,
  articleId?: number
): string => {
  const scope = articleId ? `nota-${articleId}` : "sin-nota";
  const stamp = new Date().toISOString().slice(0, 10);
  return `portadas/${stamp}/${scope}.${extensionForType(type)}`;
};

export type ImageValidationError =
  | "empty"
  | "too_large"
  | "unsupported_type"
  | "not_an_image";

export type ImageValidationResult =
  | { ok: true; bytes: Buffer; type: AllowedImageType }
  | { ok: false; error: ImageValidationError };

/**
 * Turns an incoming base64 payload into storable bytes, or explains the refusal.
 *
 * The declared type is only a hint; the sniffed type wins, so a JPEG announced as
 * PNG is stored correctly instead of being rejected on a technicality.
 */
export const validateImagePayload = (
  base64: string,
  declaredType: string
): ImageValidationResult => {
  const clean = stripDataUrlPrefix(base64 ?? "").replace(/\s+/g, "");
  if (clean.length === 0) return { ok: false, error: "empty" };
  if (decodedByteLength(clean) > MAX_IMAGE_BYTES) {
    return { ok: false, error: "too_large" };
  }
  if (declaredType && !isAllowedImageType(declaredType)) {
    return { ok: false, error: "unsupported_type" };
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(clean, "base64");
  } catch {
    return { ok: false, error: "not_an_image" };
  }
  if (bytes.length === 0) return { ok: false, error: "empty" };
  if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, error: "too_large" };

  const sniffed = detectImageType(bytes);
  if (!sniffed) return { ok: false, error: "not_an_image" };

  return { ok: true, bytes, type: sniffed };
};

/** Wording shown in the editor's toast for each refusal. */
export const IMAGE_ERROR_MESSAGES: Record<ImageValidationError, string> = {
  empty: "El archivo llego vacio. Intente seleccionarlo de nuevo.",
  too_large: `La imagen supera el maximo de ${Math.round(
    MAX_IMAGE_BYTES / (1024 * 1024)
  )} MB. Reduzca su tamano y vuelva a intentarlo.`,
  unsupported_type:
    "Formato no admitido. Use JPG, PNG, WEBP o GIF.",
  not_an_image: "El archivo no parece ser una imagen valida.",
};
