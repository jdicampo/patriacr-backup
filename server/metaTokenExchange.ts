/**
 * Exchanges a short-lived Meta token for a permanent Page token.
 *
 * Why this exists: every user token pasted by hand expires within hours (one of
 * them died at 13:00, minutes before it could be used). Meta only issues long-lived
 * tokens to a caller that proves it owns the app, which requires the app secret —
 * that is the whole reason a permanent token could not be produced before.
 *
 * The chain is fixed by Meta and has three links:
 *   1. short-lived user token + app id + app secret -> long-lived user token (60d)
 *   2. long-lived user token -> Page token, which for a long-lived user token has
 *      NO expiry at all (`expires_at: 0` in debug_token)
 *   3. the Page token is what publishes; it survives until the password changes or
 *      the permission is revoked.
 */
import { ENV } from "./_core/env";

const GRAPH = "https://graph.facebook.com/v21.0";

export type TokenExchange =
  | { ok: true; pageToken: string; pageId: string; pageName: string; neverExpires: boolean }
  | { ok: false; error: string };

type GraphError = { error?: { message?: string; code?: number } };

const graph = async (path: string, params: Record<string, string>) => {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${GRAPH}/${path}?${query}`);
  const payload = (await response.json()) as GraphError & Record<string, unknown>;
  if (payload.error) {
    throw new Error(
      `${payload.error.message ?? "error de Graph"} (código ${payload.error.code ?? "?"})`
    );
  }
  return payload;
};

/**
 * Reads the app id from the token itself.
 *
 * The owner supplies the secret but not the numeric app id, and `debug_token`
 * called with an app access token (`<id>|<secret>`) needs the id we are looking
 * for. The way out is that a token inspected with itself still reports its app id.
 */
export const readAppId = async (userToken: string): Promise<string> => {
  const payload = await graph("debug_token", {
    input_token: userToken,
    access_token: userToken,
  });
  const data = payload.data as { app_id?: string } | undefined;
  if (!data?.app_id) throw new Error("El token no revela el ID de la aplicación.");
  return data.app_id;
};

/** Step 1: short-lived user token -> long-lived user token (60 days). */
export const toLongLivedUserToken = async (
  userToken: string,
  appId: string
): Promise<string> => {
  const payload = await graph("oauth/access_token", {
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: ENV.metaAppSecret,
    fb_exchange_token: userToken,
  });
  const token = payload.access_token as string | undefined;
  if (!token) throw new Error("Meta no devolvió el token de larga duración.");
  return token;
};

/** Step 2: long-lived user token -> Page token, which does not expire. */
export const toPageToken = async (
  longLivedUserToken: string,
  pageId: string
): Promise<{ token: string; name: string }> => {
  const payload = await graph("me/accounts", {
    access_token: longLivedUserToken,
    fields: "id,name,access_token",
  });
  const pages = (payload.data ?? []) as Array<{
    id?: string;
    name?: string;
    access_token?: string;
  }>;
  const page = pages.find(entry => entry.id === pageId) ?? pages[0];
  if (!page?.access_token) {
    throw new Error(
      `La cuenta no administra la Página ${pageId}. Páginas visibles: ${
        pages.map(p => `${p.name} (${p.id})`).join(", ") || "ninguna"
      }.`
    );
  }
  return { token: page.access_token, name: page.name ?? "" };
};

/** Confirms the resulting Page token truly never expires. */
export const confirmNeverExpires = async (pageToken: string): Promise<boolean> => {
  const payload = await graph("debug_token", {
    input_token: pageToken,
    access_token: pageToken,
  });
  const data = payload.data as { expires_at?: number } | undefined;
  // Meta reports 0 for tokens without an expiry date.
  return data?.expires_at === 0;
};

/** Runs the whole chain, reporting the first failure in plain Spanish. */
export async function exchangeForPermanentPageToken(
  userToken: string
): Promise<TokenExchange> {
  if (!ENV.metaAppSecret) {
    return { ok: false, error: "Falta META_APP_SECRET; sin él Meta no emite tokens de larga duración." };
  }
  try {
    const appId = ENV.metaAppId || (await readAppId(userToken));
    const longLived = await toLongLivedUserToken(userToken, appId);
    const page = await toPageToken(longLived, ENV.metaPageId);
    const neverExpires = await confirmNeverExpires(page.token);
    return {
      ok: true,
      pageToken: page.token,
      pageId: ENV.metaPageId,
      pageName: page.name,
      neverExpires,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
