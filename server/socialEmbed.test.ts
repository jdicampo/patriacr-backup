import { describe, expect, it } from "vitest";
import {
  normalizeSocialEmbedUrl,
  socialEmbedProvider,
  socialEmbedRenderMode,
} from "../shared/socialEmbed";

describe("normalizeSocialEmbedUrl", () => {
  it("acepta un permalink público de Facebook", () => {
    const result = normalizeSocialEmbedUrl(
      "https://www.facebook.com/diariopatriacr/posts/1234567890/?utm_source=test"
    );

    expect(result).toEqual({
      ok: true,
      provider: "facebook",
      url: "https://www.facebook.com/diariopatriacr/posts/1234567890/?utm_source=test",
    });
  });

  it("acepta enlaces de compartir de Facebook copiados desde móvil", () => {
    expect(
      normalizeSocialEmbedUrl("https://www.facebook.com/share/p/1AbCdEfGhJ/")
    ).toEqual({
      ok: true,
      provider: "facebook",
      url: "https://www.facebook.com/share/p/1AbCdEfGhJ/",
    });
    expect(
      normalizeSocialEmbedUrl("https://www.facebook.com/share/1ZyXwVuTsR/")
    ).toEqual({
      ok: true,
      provider: "facebook",
      url: "https://www.facebook.com/share/1ZyXwVuTsR/",
    });
    expect(
      socialEmbedRenderMode("https://www.facebook.com/share/v/1EvxXBPiLY/")
    ).toBe("external");
  });

  it("acepta posts y reels públicos de Instagram", () => {
    const result = normalizeSocialEmbedUrl("https://www.instagram.com/reel/ABCdef123/");

    expect(result).toEqual({
      ok: true,
      provider: "instagram",
      url: "https://www.instagram.com/reel/ABCdef123/",
    });
    expect(socialEmbedProvider(result.ok ? result.url : null)).toBe("instagram");
    expect(socialEmbedRenderMode(result.ok ? result.url : null)).toBe("embed");
  });

  it("rechaza URLs ajenas, enlaces privados y protocolos inseguros", () => {
    expect(normalizeSocialEmbedUrl("https://example.com/post/1").ok).toBe(false);
    expect(normalizeSocialEmbedUrl("http://www.facebook.com/page/posts/1").ok).toBe(false);
    expect(normalizeSocialEmbedUrl("https://www.instagram.com/usuario/").ok).toBe(false);
  });
});
