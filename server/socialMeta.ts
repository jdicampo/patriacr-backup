/**
 * Thin client over the Meta Graph API for the two things PatriaCR needs:
 * publishing a photo with a caption, and leaving the story link as the first
 * comment.
 *
 * Two deliberate design choices, both learned the hard way against the live API:
 *
 * 1. Facebook photos are uploaded as **multipart bytes**, not as a URL. Article
 *    images live behind `/manus-storage/...`, which redirects to a signed
 *    CloudFront URL that expires within hours. Handing Meta a URL that may have
 *    expired by the time it fetches is a silent failure; sending the bytes is
 *    not.
 * 2. Instagram has no bytes upload — its container step *requires* a public URL.
 *    So that path signs a fresh URL right before the call and keeps the window
 *    as short as possible.
 */
import { ENV } from "./_core/env";

/** Graph API version pinned so a Meta upgrade cannot change behaviour silently. */
export const GRAPH_VERSION = "v21.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

export type MetaCredentials = {
  pageId: string;
  pageToken: string;
  igId: string;
};

/** Reads the credentials injected as project secrets. */
export const getMetaCredentials = (): MetaCredentials => ({
  pageId: ENV.metaPageId.trim(),
  pageToken: ENV.metaPageToken.trim(),
  igId: ENV.metaIgId.trim(),
});

export const hasFacebookCredentials = (c: MetaCredentials): boolean =>
  c.pageId.length > 0 && c.pageToken.length > 0;

export const hasInstagramCredentials = (c: MetaCredentials): boolean =>
  c.igId.length > 0 && c.pageToken.length > 0;

/**
 * Turns a Graph API error body into something an editor can act on.
 *
 * Meta's own messages are written for developers ("(#200) requires
 * pages_manage_engagement"), so the codes that have a known cause get a plain
 * Spanish explanation attached.
 */
export function describeMetaError(payload: unknown, status?: number): string {
  const error = (payload as { error?: Record<string, unknown> } | null)?.error;
  if (!error) {
    return status ? `Error HTTP ${status} de Meta` : "Error desconocido de Meta";
  }
  const code = Number(error.code ?? 0);
  const subcode = Number(error.error_subcode ?? 0);
  const message = String(error.message ?? "sin mensaje");
  const hints: Record<number, string> = {
    190: "El token de la Página caducó o fue revocado; hay que generarlo de nuevo.",
    200: "Al token le falta un permiso (pages_manage_posts para publicar, pages_manage_engagement para comentar).",
    9: "Se alcanzó el tope de publicaciones que Meta permite en 24 horas.",
    4: "Se superó el límite de llamadas a la API; conviene esperar antes de reintentar.",
    100: "Un parámetro de la llamada es inválido, normalmente la imagen o el identificador.",
    1: "Error interno de Meta, casi siempre transitorio.",
    2: "Error temporal de Meta; el reintento suele funcionar.",
  };
  const hint = hints[code];
  const codes = subcode ? `código ${code}/${subcode}` : `código ${code}`;
  return hint ? `${message} (${codes}). ${hint}` : `${message} (${codes})`;
}

class MetaApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MetaApiError";
  }
}

/** POSTs to the Graph API and normalises failures into readable errors. */
async function graphPost(
  path: string,
  body: URLSearchParams | FormData
): Promise<Record<string, unknown>> {
  const response = await fetch(`${GRAPH_BASE}/${path}`, {
    method: "POST",
    body,
  });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new MetaApiError(describeMetaError(payload, response.status));
  }
  return (payload as Record<string, unknown>) ?? {};
}

/** GETs from the Graph API, used for the credential probe. */
async function graphGet(
  path: string,
  params: Record<string, string>
): Promise<Record<string, unknown>> {
  const url = new URL(`${GRAPH_BASE}/${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const response = await fetch(url);
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new MetaApiError(describeMetaError(payload, response.status));
  }
  return (payload as Record<string, unknown>) ?? {};
}

export type PhotoUpload = {
  bytes: Buffer;
  contentType: string;
  filename: string;
};

export type PublishOutcome = {
  postId: string;
  commentId?: string;
  commentPosted: boolean;
  /** Set when the post succeeded but the link comment did not. */
  commentError?: string;
};

/**
 * Publishes a photo with its caption to the Page, then adds the link as the
 * first comment.
 *
 * A failed comment does *not* fail the whole operation: the post is already
 * public at that point, so the outcome reports the partial state and the panel
 * shows it. Pretending it fully succeeded would hide a broken link strategy.
 */
export async function publishToFacebook(options: {
  credentials: MetaCredentials;
  caption: string;
  photo: PhotoUpload;
  linkUrl?: string;
  /**
   * Invoked the instant Meta confirms the post, before the link comment is
   * attempted. The post is public from that moment, so the caller must be able to
   * record it before anything else can fail. A crash after this point used to
   * leave the row in `pending` with no post id, the reaper flipped it to `failed`,
   * and the story was published all over again on the next tick.
   */
  onPostCreated?: (postId: string) => Promise<void>;
}): Promise<PublishOutcome> {
  const { credentials, caption, photo, linkUrl, onPostCreated } = options;
  if (!hasFacebookCredentials(credentials)) {
    throw new MetaApiError(
      "Faltan credenciales de Facebook (META_PAGE_ID y META_PAGE_TOKEN)."
    );
  }

  const form = new FormData();
  form.append("access_token", credentials.pageToken);
  form.append("caption", caption);
  form.append("published", "true");
  form.append(
    "source",
    new Blob([new Uint8Array(photo.bytes)], { type: photo.contentType }),
    photo.filename
  );

  const posted = await graphPost(`${credentials.pageId}/photos`, form);
  // `post_id` is the Page post ("pageid_postid"); `id` alone is the photo node.
  // Comments must target the post, so prefer post_id when present.
  const postId = String(posted.post_id ?? posted.id ?? "");
  if (!postId) {
    throw new MetaApiError("Meta no devolvió el identificador de la publicación.");
  }

  // Record first, comment second. A bookkeeping error must never hide a post that
  // already exists on the Page, so the callback's own failure is swallowed here.
  if (onPostCreated) {
    try {
      await onPostCreated(postId);
    } catch (error) {
      console.error(
        "[social] No se pudo registrar la publicacion recien creada:",
        error instanceof Error ? error.message : error
      );
    }
  }

  if (!linkUrl) {
    return { postId, commentPosted: false };
  }

  try {
    const comment = await graphPost(
      `${postId}/comments`,
      new URLSearchParams({
        access_token: credentials.pageToken,
        message: linkUrl,
      })
    );
    return {
      postId,
      commentId: String(comment.id ?? ""),
      commentPosted: true,
    };
  } catch (error) {
    return {
      postId,
      commentPosted: false,
      commentError: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Publishes to Instagram: create a media container from a public JPEG URL, then
 * publish it, then comment the link.
 *
 * Instagram rejects PNG, so the caller must hand over a JPEG URL.
 */
export async function publishToInstagram(options: {
  credentials: MetaCredentials;
  caption: string;
  imageUrl: string;
  linkUrl?: string;
  /** Same contract as the Facebook path: persist the post before commenting. */
  onPostCreated?: (postId: string) => Promise<void>;
}): Promise<PublishOutcome> {
  const { credentials, caption, imageUrl, linkUrl, onPostCreated } = options;
  if (!hasInstagramCredentials(credentials)) {
    throw new MetaApiError(
      "Instagram no está vinculado todavía (falta META_IG_ID)."
    );
  }

  const container = await graphPost(
    `${credentials.igId}/media`,
    new URLSearchParams({
      access_token: credentials.pageToken,
      image_url: imageUrl,
      caption,
    })
  );
  const containerId = String(container.id ?? "");
  if (!containerId) {
    throw new MetaApiError("Instagram no devolvió el contenedor de la imagen.");
  }

  const published = await graphPost(
    `${credentials.igId}/media_publish`,
    new URLSearchParams({
      access_token: credentials.pageToken,
      creation_id: containerId,
    })
  );
  const postId = String(published.id ?? "");
  if (!postId) {
    throw new MetaApiError("Instagram no devolvió el identificador del post.");
  }

  if (onPostCreated) {
    try {
      await onPostCreated(postId);
    } catch (error) {
      console.error(
        "[social] No se pudo registrar la publicacion de Instagram:",
        error instanceof Error ? error.message : error
      );
    }
  }

  if (!linkUrl) return { postId, commentPosted: false };

  try {
    const comment = await graphPost(
      `${postId}/comments`,
      new URLSearchParams({
        access_token: credentials.pageToken,
        message: linkUrl,
      })
    );
    return { postId, commentId: String(comment.id ?? ""), commentPosted: true };
  } catch (error) {
    return {
      postId,
      commentPosted: false,
      commentError: error instanceof Error ? error.message : String(error),
    };
  }
}

export type CredentialProbe = {
  facebookReady: boolean;
  instagramReady: boolean;
  pageName?: string;
  instagramUsername?: string;
  expiresAt?: Date;
  error?: string;
};

/**
 * Asks Meta when the stored Page token stops working.
 *
 * `debug_token` answers `expires_at: 0` for tokens that never expire, which is
 * exactly the state the newsroom wants; anything else is a countdown the panel
 * must surface before a scheduled post discovers it the hard way.
 *
 * Returns `null` when the answer cannot be trusted (network error, missing
 * field), so callers can tell "no expiry" apart from "unknown".
 */
export async function fetchTokenExpiry(): Promise<
  { neverExpires: true } | { neverExpires: false; expiresAt: Date } | null
> {
  const credentials = getMetaCredentials();
  if (!hasFacebookCredentials(credentials)) return null;
  try {
    const payload = await graphGet("debug_token", {
      input_token: credentials.pageToken,
      access_token: credentials.pageToken,
    });
    const data = payload.data as { expires_at?: unknown } | undefined;
    const raw = Number(data?.expires_at ?? Number.NaN);
    if (!Number.isFinite(raw)) return null;
    if (raw === 0) return { neverExpires: true };
    return { neverExpires: false, expiresAt: new Date(raw * 1000) };
  } catch {
    return null;
  }
}

/**
 * Checks the stored credentials without publishing anything, so the panel can
 * tell an editor "the token expires on such a date" instead of only finding out
 * when a scheduled post fails.
 */
export async function probeMetaCredentials(): Promise<CredentialProbe> {
  const credentials = getMetaCredentials();
  if (!hasFacebookCredentials(credentials)) {
    return {
      facebookReady: false,
      instagramReady: false,
      error: "No hay credenciales configuradas.",
    };
  }
  try {
    const page = await graphGet(credentials.pageId, {
      access_token: credentials.pageToken,
      fields: "name,instagram_business_account{username}",
    });
    const ig = page.instagram_business_account as
      | { username?: string }
      | undefined;
    const expiry = await fetchTokenExpiry();
    return {
      facebookReady: true,
      instagramReady: hasInstagramCredentials(credentials),
      pageName: typeof page.name === "string" ? page.name : undefined,
      instagramUsername: ig?.username,
      expiresAt:
        expiry && expiry.neverExpires === false ? expiry.expiresAt : undefined,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const expiry = await fetchTokenExpiry();
    return {
      facebookReady: false,
      instagramReady: false,
      error: message,
      expiresAt:
        expiry && expiry.neverExpires === false ? expiry.expiresAt : undefined,
    };
  }
}
