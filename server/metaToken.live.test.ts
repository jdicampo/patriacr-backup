/**
 * Live credential check.
 *
 * Runs against the real Graph API on purpose: the failure this catches is an
 * expired or revoked Page token, which no mock can reproduce. Three separate
 * tokens died before this project got a permanent one, so the check confirms not
 * only that publishing works but that the token has no expiry date at all.
 *
 * Skipped when META_PAGE_TOKEN is absent so the suite still runs offline.
 */
import { describe, expect, it } from "vitest";
import { ENV } from "./_core/env";

const GRAPH = "https://graph.facebook.com/v21.0";
const configured = Boolean(ENV.metaPageToken && ENV.metaPageId);

describe.skipIf(!configured)("credenciales de Meta en vivo", () => {
  it("el token identifica la Página de PatriaCR", async () => {
    const response = await fetch(
      `${GRAPH}/${ENV.metaPageId}?fields=id,name&access_token=${ENV.metaPageToken}`
    );
    const payload = (await response.json()) as {
      id?: string;
      name?: string;
      error?: { message?: string };
    };
    expect(payload.error?.message).toBeUndefined();
    expect(payload.id).toBe(ENV.metaPageId);
    expect(payload.name).toBeTruthy();
  }, 30_000);

  it("el token no tiene fecha de caducidad", async () => {
    const response = await fetch(
      `${GRAPH}/debug_token?input_token=${ENV.metaPageToken}&access_token=${ENV.metaPageToken}`
    );
    const payload = (await response.json()) as {
      data?: { expires_at?: number; is_valid?: boolean };
    };
    expect(payload.data?.is_valid).toBe(true);
    // Meta reports 0 for tokens that never expire.
    expect(payload.data?.expires_at).toBe(0);
  }, 30_000);

  it("el token puede publicar en la Página", async () => {
    // `publish_actions` no longer exists; the modern equivalent is the presence of
    // pages_manage_posts on the token's scope list.
    const response = await fetch(
      `${GRAPH}/debug_token?input_token=${ENV.metaPageToken}&access_token=${ENV.metaPageToken}`
    );
    const payload = (await response.json()) as { data?: { scopes?: string[] } };
    expect(payload.data?.scopes ?? []).toContain("pages_manage_posts");
  }, 30_000);
});
