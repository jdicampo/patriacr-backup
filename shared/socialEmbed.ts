export type SocialEmbedProvider = "facebook" | "instagram";
export type SocialEmbedRenderMode = "embed" | "external";

export type SocialEmbedUrlResult =
  | { ok: true; url: string | null; provider: SocialEmbedProvider | null }
  | { ok: false; message: string };

const FACEBOOK_HOSTS = new Set([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
  "fb.watch",
]);

const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com"]);

const isFacebookPostPath = (url: URL) => {
  if (url.hostname === "fb.watch") return url.pathname !== "/";
  return /\/(posts|photos|videos|reel|watch)\//.test(url.pathname) ||
    url.pathname === "/watch/" ||
    url.pathname === "/permalink.php";
};

/** Facebook's mobile share sheet gives either /share/<id> or /share/p|r|v/<id>. */
const isFacebookSharePath = (url: URL) =>
  /^\/share\/(?:[prv]\/)?[^/]+/.test(url.pathname);

const isInstagramPostPath = (url: URL) =>
  /^\/(p|reel|tv)\/[^/]+/.test(url.pathname);

/**
 * Accepts only a public permalink that Meta can render inside an editorial note.
 * We persist a clean HTTPS URL rather than raw embed markup so editors never
 * introduce arbitrary HTML or iframes into articles.
 */
export function normalizeSocialEmbedUrl(
  value: string | null | undefined
): SocialEmbedUrlResult {
  const raw = value?.trim() ?? "";
  if (!raw) return { ok: true, url: null, provider: null };

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return {
      ok: false,
      message: "Pegue un enlace completo y público de Facebook o Instagram.",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      message: "La publicación relacionada debe usar un enlace seguro https://.",
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    FACEBOOK_HOSTS.has(host) &&
    (isFacebookPostPath(parsed) || isFacebookSharePath(parsed))
  ) {
    parsed.hash = "";
    return { ok: true, url: parsed.toString(), provider: "facebook" };
  }

  if (INSTAGRAM_HOSTS.has(host) && isInstagramPostPath(parsed)) {
    parsed.hash = "";
    return { ok: true, url: parsed.toString(), provider: "instagram" };
  }

  return {
    ok: false,
    message:
      "Use el enlace de una publicación pública de Facebook o un post o reel público de Instagram.",
  };
}

export function socialEmbedProvider(
  value: string | null | undefined
): SocialEmbedProvider | null {
  const result = normalizeSocialEmbedUrl(value);
  return result.ok ? result.provider : null;
}

/**
 * Facebook's /share URLs are mobile share links, not stable public permalinks.
 * They often resolve only for signed-in viewers, so rendering their iframe would
 * leave readers with Facebook's "Video Unavailable" message.
 */
export function socialEmbedRenderMode(
  value: string | null | undefined
): SocialEmbedRenderMode | null {
  const result = normalizeSocialEmbedUrl(value);
  if (!result.ok || !result.url || !result.provider) return null;
  if (
    result.provider === "facebook" &&
    /^\/share\//.test(new URL(result.url).pathname)
  ) {
    return "external";
  }
  return "embed";
}
