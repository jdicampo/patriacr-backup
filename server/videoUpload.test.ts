/**
 * Video in a note: uploaded file, YouTube link, and search-engine visibility.
 *
 * The brief has two halves. The editor must be able to put a video in a note,
 * either from their own machine or as a YouTube link; and whatever ends up there
 * has to be something a search engine can work with. The second half is why a
 * QuickTime `.mov` is refused rather than stored, and why the sitemap grew a
 * video block.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALLOWED_VIDEO_TYPES,
  MAX_VIDEO_BYTES,
  buildVideoKey,
  detectVideoType,
  isYouTubeUrl,
  normalizeVideoUrl,
  parseYouTubeId,
  validateVideoPayload,
  VIDEO_ERROR_MESSAGES,
  youTubeEmbedUrl,
  youTubeThumbnailUrl,
  youTubeWatchUrl,
} from "./videoUpload";
import { buildSitemap, escapeXml, videoEntry } from "./sitemap";

/** Minimal MP4: the ISO base-media header is enough for the sniffer. */
const mp4Bytes = (brand = "isom"): Buffer => {
  const head = Buffer.alloc(24);
  head.writeUInt32BE(24, 0);
  head.write("ftyp", 4, "ascii");
  head.write(brand.padEnd(4, " ").slice(0, 4), 8, "ascii");
  return head;
};

const webmBytes = (): Buffer =>
  Buffer.concat([
    Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
    Buffer.alloc(20, 0x11),
  ]);

const asBase64 = (buffer: Buffer): string => buffer.toString("base64");

describe("formato del archivo de video", () => {
  it("reconoce MP4 por su cabecera ftyp", () => {
    expect(detectVideoType(mp4Bytes())).toBe("video/mp4");
    expect(detectVideoType(mp4Bytes("avc1"))).toBe("video/mp4");
    expect(detectVideoType(mp4Bytes("M4V "))).toBe("video/mp4");
  });

  it("reconoce WEBM por la firma EBML", () => {
    expect(detectVideoType(webmBytes())).toBe("video/webm");
  });

  it("distingue QuickTime, que se rechaza a proposito", () => {
    // An iPhone hands over .mov. Storing it would produce a note whose video
    // fails for part of the audience and is invisible to Google.
    expect(detectVideoType(mp4Bytes("qt  "))).toBe("video/quicktime");
  });

  it("no confunde otro archivo con un video", () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      Buffer.alloc(20),
    ]);
    expect(detectVideoType(png)).toBeNull();
  });

  it("solo admite los dos contenedores que el navegador reproduce", () => {
    expect([...ALLOWED_VIDEO_TYPES]).toEqual(["video/mp4", "video/webm"]);
  });
});

describe("validacion del archivo subido", () => {
  it("acepta un MP4 y devuelve el tipo detectado", () => {
    const result = validateVideoPayload(asBase64(mp4Bytes()), "video/mp4");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.type).toBe("video/mp4");
  });

  it("acepta la cadena completa que produce un FileReader", () => {
    const dataUrl = `data:video/mp4;base64,${asBase64(mp4Bytes())}`;
    expect(validateVideoPayload(dataUrl, "video/mp4").ok).toBe(true);
  });

  it("cree a los bytes y no a lo que declara el navegador", () => {
    // Chrome labels some MP4 files as quicktime. The file itself decides.
    const result = validateVideoPayload(
      asBase64(mp4Bytes()),
      "video/quicktime"
    );
    expect(result.ok).toBe(true);
  });

  it("rechaza QuickTime real y explica que hacer", () => {
    const result = validateVideoPayload(asBase64(mp4Bytes("qt  ")), "video/mp4");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("quicktime");
      expect(VIDEO_ERROR_MESSAGES[result.error]).toContain("MP4");
    }
  });

  it("rechaza un archivo vacio", () => {
    const result = validateVideoPayload("", "video/mp4");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("empty");
  });

  it("rechaza lo que excede el limite sin decodificarlo entero", () => {
    // Length is computed from the base64 string, so an oversized payload is
    // turned away before a buffer that big is allocated.
    const oversized = "A".repeat(Math.ceil(((MAX_VIDEO_BYTES + 1024) * 4) / 3));
    const result = validateVideoPayload(oversized, "video/mp4");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("too_large");
  });

  it("el mensaje de tamanio sugiere YouTube como alternativa", () => {
    expect(VIDEO_ERROR_MESSAGES.too_large).toContain("YouTube");
  });

  it("rechaza un archivo que no es video", () => {
    const text = Buffer.from("esto es un documento de texto cualquiera");
    const result = validateVideoPayload(asBase64(text), "video/mp4");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("not_a_video");
  });

  it("la ruta de guardado queda legible y con la extension correcta", () => {
    expect(buildVideoKey("video/mp4", 244)).toMatch(
      /^videos\/\d{4}-\d{2}-\d{2}\/nota-244\.mp4$/
    );
    expect(buildVideoKey("video/webm")).toMatch(/sin-nota\.webm$/);
  });
});

describe("enlaces de YouTube", () => {
  const id = "dQw4w9WgXcQ";

  it("entiende las formas usuales del enlace", () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&t=30s`,
      `https://www.youtube.com/watch?list=PL123&v=${id}`,
      `https://youtu.be/${id}`,
      `https://youtu.be/${id}?t=12`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/live/${id}`,
      `https://m.youtube.com/watch?v=${id}`,
      `youtube.com/watch?v=${id}`,
      id,
    ]) {
      expect(parseYouTubeId(link)).toBe(id);
    }
  });

  it("no toma por YouTube lo que no lo es", () => {
    expect(parseYouTubeId("https://vimeo.com/12345678")).toBeNull();
    expect(parseYouTubeId("https://patriacr.com/noticia/algo")).toBeNull();
    expect(parseYouTubeId("")).toBeNull();
    expect(parseYouTubeId(null)).toBeNull();
    // Right host, no video id.
    expect(parseYouTubeId("https://www.youtube.com/@patriacr")).toBeNull();
  });

  it("guarda siempre la direccion canonica del video", () => {
    const result = normalizeVideoUrl(`https://youtu.be/${id}?t=90`);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.url).toBe(youTubeWatchUrl(id));
  });

  it("construye reproductor y miniatura a partir del identificador", () => {
    expect(youTubeEmbedUrl(id)).toBe(
      `https://www.youtube-nocookie.com/embed/${id}`
    );
    expect(youTubeThumbnailUrl(id)).toContain(id);
    expect(isYouTubeUrl(youTubeWatchUrl(id))).toBe(true);
  });
});

describe("el valor guardado en la nota", () => {
  it("acepta el vacio, que significa nota sin video", () => {
    const result = normalizeVideoUrl("   ");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.url).toBe("");
  });

  it("acepta un archivo ya guardado en el sitio", () => {
    const stored = "/manus-storage/videos/2026-08-07/nota-1.mp4";
    const result = normalizeVideoUrl(stored);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.url).toBe(stored);
  });

  it("acepta una direccion externa a un MP4 o WEBM", () => {
    expect(normalizeVideoUrl("https://cdn.ejemplo.com/clip.mp4").ok).toBe(true);
    expect(normalizeVideoUrl("https://cdn.ejemplo.com/clip.webm").ok).toBe(true);
  });

  it("rechaza una pagina cualquiera pegada en el campo", () => {
    const result = normalizeVideoUrl("https://www.nacion.com/alguna-nota");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("YouTube");
  });

  it("distingue un enlace de YouTube roto de otro sitio", () => {
    const result = normalizeVideoUrl("https://www.youtube.com/results?q=algo");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("pagina del video");
  });
});

describe("visibilidad para los buscadores", () => {
  const base = {
    slug: "nota-con-video",
    title: "Título de la nota",
    description: "Descripción de la nota para los buscadores.",
    publishedAt: new Date("2026-08-07T12:00:00Z"),
  };

  it("una nota con YouTube lleva reproductor y miniatura de YouTube", () => {
    const entry = videoEntry({
      ...base,
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(entry).toContain("<video:player_loc>");
    expect(entry).toContain("i.ytimg.com/vi/dQw4w9WgXcQ");
    expect(entry).toContain("<video:publication_date>");
  });

  it("una nota con archivo propio usa su portada como miniatura", () => {
    const entry = videoEntry({
      ...base,
      videoUrl: "/manus-storage/videos/2026-08-07/nota-1.mp4",
      imageUrl: "/manus-storage/portadas/2026-08-07/nota-1.jpg",
    });
    expect(entry).toContain("<video:content_loc>");
    expect(entry).toContain("https://patriacr.com/manus-storage/videos");
    expect(entry).toContain("portadas");
  });

  it("sin miniatura se omite el bloque en vez de emitirlo incompleto", () => {
    // Google requires a thumbnail; a partial block is worse than none.
    const entry = videoEntry({
      ...base,
      videoUrl: "/manus-storage/videos/2026-08-07/nota-1.mp4",
      imageUrl: null,
    });
    expect(entry).toBe("");
  });

  it("una nota sin video no lleva bloque de video", () => {
    expect(videoEntry({ ...base, videoUrl: null })).toBe("");
  });

  it("el sitemap incluye portada, secciones y las notas", () => {
    const xml = buildSitemap([
      { ...base, videoUrl: null },
      {
        ...base,
        slug: "otra-nota",
        videoUrl: "https://youtu.be/dQw4w9WgXcQ",
      },
    ]);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain("sitemap-video/1.1");
    expect(xml).toContain("https://patriacr.com/</loc>");
    expect(xml).toContain("https://patriacr.com/seccion/deportes");
    expect(xml).toContain("https://patriacr.com/noticia/nota-con-video");
    expect(xml).toContain("https://patriacr.com/noticia/otra-nota");
    expect(xml).toContain("<video:video>");
    expect(xml.trimEnd().endsWith("</urlset>")).toBe(true);
  });

  it("escapa los caracteres que romperian el XML", () => {
    expect(escapeXml('Chaves & "la prensa" <ya>')).toBe(
      "Chaves &amp; &quot;la prensa&quot; &lt;ya&gt;"
    );
    const xml = buildSitemap([
      {
        ...base,
        title: 'Título con & y "comillas"',
        slug: "nota-con-&-raro",
        videoUrl: "https://youtu.be/dQw4w9WgXcQ",
        imageUrl: null,
      },
    ]);
    expect(xml).not.toMatch(/<video:title>[^<]*&(?!amp;|quot;|lt;|gt;|apos;)/);
    expect(xml).toContain("nota-con-&amp;-raro");
  });

  it("robots.txt apunta al sitemap y la ruta esta registrada", () => {
    const robots = readFileSync(join(process.cwd(), "server/wellKnown.ts"), "utf8");
    expect(robots).toContain("Sitemap: https://patriacr.com/sitemap.xml");
    const bootstrap = readFileSync(
      join(process.cwd(), "server/_core/index.ts"),
      "utf8"
    );
    // The route must be registered before the SPA catch-all, which would answer
    // /sitemap.xml with index.html — the bug this replaces.
    expect(bootstrap).toContain("registerSitemapRoute(app)");
    expect(bootstrap.indexOf("registerSitemapRoute(app)")).toBeLessThan(
      bootstrap.indexOf("serveStatic(app)")
    );
  });
});

describe("integracion en el panel y en la nota", () => {
  const read = (relative: string) =>
    readFileSync(join(process.cwd(), relative), "utf8");

  it("el editor ofrece subir un video y pegar un enlace", () => {
    const editor = read("client/src/pages/admin/ArticleEditor.tsx");
    expect(editor).toContain("uploadArticleVideo");
    expect(editor).toContain("Subir un video");
    expect(editor).toContain("Quitar el video");
    expect(editor).toContain('accept="video/mp4,video/webm"');
  });

  it("el editor envia el video al guardar", () => {
    const editor = read("client/src/pages/admin/ArticleEditor.tsx");
    expect(editor).toContain("videoUrl: form.videoUrl.trim()");
  });

  it("crear y editar aceptan el campo de video", () => {
    const router = read("server/routers/admin.ts");
    expect(router).toContain("uploadArticleVideo");
    expect(router).toContain("normalizeVideoUrl");
    // Both write paths must normalise, or a bad value slips in through one.
    expect(router.match(/normalizeVideoUrl\(/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("la nota emite el marcado VideoObject", () => {
    const player = read("client/src/components/ArticleVideo.tsx");
    expect(player).toContain("VideoObject");
    expect(player).toContain("application/ld+json");
    expect(player).toContain("thumbnailUrl");
    expect(player).toContain("uploadDate");
    // Duration is intentionally absent: we do not decode the file, and a guessed
    // value would be wrong metadata rather than missing metadata.
    expect(player).not.toContain("duration:");
  });

  it("el interruptor de publicidad propia ya se puede guardar", () => {
    // Found while working here: the switch was drawn in Ajustes but its key was
    // missing from the editable schema, so the value was dropped on save.
    expect(read("server/routers/admin.ts")).toContain("houseAdsEnabled");
  });
});
