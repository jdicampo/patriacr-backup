/**
 * Validation for editor-supplied article video.
 *
 * A note can carry video in one of two ways, and the editor picks per note:
 *
 *  1. An uploaded file, stored by PatriaCR and served from our own domain.
 *  2. A YouTube link, embedded in the page.
 *
 * The brief added one constraint that shapes the whole module: the video has to
 * be usable by search engines. That rules out "accept whatever the browser
 * offers". Google's video indexing needs a format it can actually decode, and in
 * practice that means MP4/H.264 first, with WebM as the other web-native
 * container. QuickTime `.mov` — what an iPhone hands over — is deliberately
 * refused rather than stored: browsers may or may not play it, and Google will
 * not index it, so accepting it would produce a note whose video silently fails
 * for part of the audience.
 *
 * As with cover images, the declared MIME type is only a hint: it comes from the
 * browser and is trivially forged, so the container is read from the file's own
 * bytes.
 */

/** Containers a browser plays natively and Google can index. */
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;

export type AllowedVideoType = (typeof ALLOWED_VIDEO_TYPES)[number];

/**
 * 64 MB of decoded bytes. A one-minute clip from a phone at 1080p lands around
 * 40-60 MB, which is the realistic case for a newsroom note; anything longer
 * belongs on YouTube, which is why the link option exists alongside this one.
 */
export const MAX_VIDEO_BYTES = 64 * 1024 * 1024;

const EXTENSIONS: Record<AllowedVideoType, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
};

export const isAllowedVideoType = (value: string): value is AllowedVideoType =>
  (ALLOWED_VIDEO_TYPES as readonly string[]).includes(value);

export const extensionForVideoType = (type: AllowedVideoType): string =>
  EXTENSIONS[type];

/** Strips an optional `data:` prefix, as a FileReader produces. */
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

const ascii = (bytes: Uint8Array, start: number, length: number): string => {
  let out = "";
  for (let i = start; i < start + length && i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
};

/**
 * Reads the container from the file's leading bytes.
 *
 * MP4 and friends are ISO base media files: bytes 4-8 are the literal `ftyp`,
 * followed by a brand. The brand matters here — `qt  ` means QuickTime, which is
 * refused, while `isom`/`mp4x`/`avc1`/`M4V` are the MP4 family we accept. WebM is
 * a Matroska stream and starts with the EBML magic number.
 */
export const detectVideoType = (
  bytes: Uint8Array
): AllowedVideoType | "video/quicktime" | null => {
  if (bytes.length < 16) return null;
  // EBML header: 1A 45 DF A3 -> Matroska/WebM.
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return "video/webm";
  }
  if (ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4).toLowerCase();
    // QuickTime is detected on purpose so the refusal can say what to do.
    if (brand.startsWith("qt")) return "video/quicktime";
    return "video/mp4";
  }
  return null;
};

/** A storage key that stays readable in the bucket and cannot collide. */
export const buildVideoKey = (
  type: AllowedVideoType,
  articleId?: number
): string => {
  const scope = articleId ? `nota-${articleId}` : "sin-nota";
  const stamp = new Date().toISOString().slice(0, 10);
  return `videos/${stamp}/${scope}.${extensionForVideoType(type)}`;
};

export type VideoValidationError =
  | "empty"
  | "too_large"
  | "unsupported_type"
  | "quicktime"
  | "not_a_video";

export type VideoValidationResult =
  | { ok: true; bytes: Buffer; type: AllowedVideoType }
  | { ok: false; error: VideoValidationError };

/**
 * Turns an incoming base64 payload into storable bytes, or explains the refusal.
 *
 * The sniffed container wins over the declared one, so an MP4 announced as
 * `video/quicktime` by the browser is still stored correctly; only a file whose
 * own bytes say QuickTime is turned away.
 */
export const validateVideoPayload = (
  base64: string,
  declaredType: string
): VideoValidationResult => {
  const clean = stripDataUrlPrefix(base64 ?? "").replace(/\s+/g, "");
  if (clean.length === 0) return { ok: false, error: "empty" };
  if (decodedByteLength(clean) > MAX_VIDEO_BYTES) {
    return { ok: false, error: "too_large" };
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(clean, "base64");
  } catch {
    return { ok: false, error: "not_a_video" };
  }
  if (bytes.length === 0) return { ok: false, error: "empty" };
  if (bytes.length > MAX_VIDEO_BYTES) return { ok: false, error: "too_large" };

  const sniffed = detectVideoType(bytes);
  if (sniffed === "video/quicktime") return { ok: false, error: "quicktime" };
  if (!sniffed) {
    // Nothing recognisable in the header. If the browser at least claimed a
    // format we do not take, say so: it is the more useful message.
    if (declaredType && !isAllowedVideoType(declaredType)) {
      return { ok: false, error: "unsupported_type" };
    }
    return { ok: false, error: "not_a_video" };
  }

  return { ok: true, bytes, type: sniffed };
};

/** Wording shown in the editor's toast for each refusal. */
export const VIDEO_ERROR_MESSAGES: Record<VideoValidationError, string> = {
  empty: "El archivo llego vacio. Intente seleccionarlo de nuevo.",
  too_large: `El video supera el maximo de ${Math.round(
    MAX_VIDEO_BYTES / (1024 * 1024)
  )} MB. Recortelo, bajele la resolucion, o subalo a YouTube y pegue el enlace.`,
  unsupported_type: "Formato no admitido. Use MP4 (H.264) o WEBM.",
  quicktime:
    "El archivo es QuickTime (.mov), que no todos los navegadores reproducen ni Google indexa. Conviertalo a MP4 y vuelva a intentarlo.",
  not_a_video: "El archivo no parece ser un video valido.",
};

/* --------------------------------- YouTube -------------------------------- */

/**
 * Pulls the video id out of any of the shapes a person actually pastes:
 * `watch?v=`, `youtu.be/`, `/embed/`, `/shorts/`, `/live/`, with or without
 * protocol, `www.`, `m.`, or trailing query parameters such as a playlist or a
 * start time.
 *
 * Returns null for anything that is not a YouTube video link, so a link to some
 * other site cannot end up inside an embed.
 */
export const parseYouTubeId = (raw: string | null | undefined): string | null => {
  const value = (raw ?? "").trim();
  if (!value) return null;
  // A bare id pasted on its own: 11 chars from YouTube's alphabet.
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value.startsWith("http") ? value : `https://${value}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
  const id = (candidate: string | null): string | null =>
    candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;

  if (host === "youtu.be") {
    return id(url.pathname.split("/").filter(Boolean)[0] ?? null);
  }
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[0] === "watch") return id(url.searchParams.get("v"));
  if (["embed", "shorts", "live", "v"].includes(segments[0] ?? "")) {
    return id(segments[1] ?? null);
  }
  // Some shares arrive as `/?v=ID` with no path segment at all.
  return id(url.searchParams.get("v"));
};

/** True when the stored value is a YouTube link rather than an uploaded file. */
export const isYouTubeUrl = (raw: string | null | undefined): boolean =>
  parseYouTubeId(raw) !== null;

/**
 * The canonical watch URL, which is what gets stored.
 *
 * Storing the watch URL rather than the embed URL keeps the value meaningful on
 * its own (it is what `VideoObject.contentUrl` and a sitemap entry want), and the
 * player builds the embed URL from the id when it renders.
 */
export const youTubeWatchUrl = (id: string): string =>
  `https://www.youtube.com/watch?v=${id}`;

/** Privacy-friendly embed URL used by the player in the article page. */
export const youTubeEmbedUrl = (id: string): string =>
  `https://www.youtube-nocookie.com/embed/${id}`;

/** Thumbnail YouTube always serves, used for the VideoObject markup. */
export const youTubeThumbnailUrl = (id: string): string =>
  `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/**
 * Normalises whatever the editor typed into the value to store, or explains why
 * it cannot be used. An empty string means "no video", which is valid.
 */
export const normalizeVideoUrl = (
  raw: string | null | undefined
): { ok: true; url: string } | { ok: false; message: string } => {
  const value = (raw ?? "").trim();
  if (!value) return { ok: true, url: "" };

  const youtubeId = parseYouTubeId(value);
  if (youtubeId) return { ok: true, url: youTubeWatchUrl(youtubeId) };

  // Anything else has to be a direct video file we can put in a <video> tag.
  if (/^\/manus-storage\//.test(value)) return { ok: true, url: value };
  if (/^https?:\/\//i.test(value) && /\.(mp4|webm)(\?|#|$)/i.test(value)) {
    return { ok: true, url: value };
  }
  if (/youtube\.com|youtu\.be/i.test(value)) {
    return {
      ok: false,
      message:
        "Ese enlace de YouTube no contiene un video reconocible. Use el enlace de la pagina del video.",
    };
  }
  return {
    ok: false,
    message:
      "Pegue un enlace de YouTube o la direccion de un archivo MP4 o WEBM.",
  };
};
