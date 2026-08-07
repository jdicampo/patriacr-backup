/**
 * The site's XML sitemap, including the video extension.
 *
 * `robots.txt` has been pointing crawlers at `/sitemap.xml` for a while, but no
 * such file existed: the SPA catch-all answered with `index.html`, so every
 * crawler that followed the pointer got a page instead of an index. Nothing was
 * being listed for the search engines by that route.
 *
 * Notes that carry video also get a `<video:video>` block. That is the part the
 * brief asked for: the `VideoObject` markup on the page tells a crawler about the
 * video once it renders the page, and the sitemap entry is what invites it to
 * come and look in the first place.
 */
import type { Express, Request, Response } from "express";
import { SECTION_KEYS } from "../shared/sections";
import { listPublishedArticles } from "./newsroomDb";
import { youTubeIdFor } from "./videoSeo";

/** Canonical origin. Kept absolute because a sitemap requires full URLs. */
const SITE = "https://patriacr.com";

/** Escapes the five characters XML cannot carry raw inside a text node. */
export const escapeXml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const isoDay = (value: Date | string | null | undefined): string =>
  value ? new Date(value).toISOString() : new Date().toISOString();

export type SitemapArticle = {
  slug: string;
  title: string;
  description: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  publishedAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

/** Absolute URL for a value that may already be absolute or site-relative. */
const absolute = (value: string): string =>
  /^https?:\/\//i.test(value) ? value : `${SITE}${value.startsWith("/") ? "" : "/"}${value}`;

/**
 * The `<video:video>` block for one note, or an empty string when the note has
 * no usable video. Google requires a thumbnail, a title and a description, so a
 * note whose video is a hosted file with no cover image is listed without the
 * video extension rather than with an incomplete block.
 */
export const videoEntry = (article: SitemapArticle): string => {
  const url = (article.videoUrl ?? "").trim();
  if (!url) return "";
  const youTube = youTubeIdFor(url);
  const thumbnail = youTube
    ? `https://i.ytimg.com/vi/${youTube}/hqdefault.jpg`
    : (article.imageUrl ?? "").trim();
  if (!thumbnail) return "";

  const player = youTube
    ? `    <video:player_loc>https://www.youtube-nocookie.com/embed/${youTube}</video:player_loc>\n`
    : `    <video:content_loc>${escapeXml(absolute(url))}</video:content_loc>\n`;

  return (
    "  <video:video>\n" +
    `    <video:thumbnail_loc>${escapeXml(absolute(thumbnail))}</video:thumbnail_loc>\n` +
    `    <video:title>${escapeXml(article.title)}</video:title>\n` +
    `    <video:description>${escapeXml(article.description.slice(0, 2048))}</video:description>\n` +
    player +
    `    <video:publication_date>${isoDay(article.publishedAt)}</video:publication_date>\n` +
    "    <video:family_friendly>yes</video:family_friendly>\n" +
    "  </video:video>\n"
  );
};

/** Builds the whole document from the published notes. */
export const buildSitemap = (articles: SitemapArticle[]): string => {
  const parts: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"' +
      ' xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
    `<url><loc>${SITE}/</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
  ];

  for (const section of SECTION_KEYS) {
    parts.push(
      `<url><loc>${SITE}/seccion/${section}</loc><changefreq>hourly</changefreq><priority>0.8</priority></url>`
    );
  }
  for (const path of ["/archivo", "/contacto", "/principios-editoriales"]) {
    parts.push(
      `<url><loc>${SITE}${path}</loc><changefreq>weekly</changefreq><priority>0.4</priority></url>`
    );
  }

  for (const article of articles) {
    const video = videoEntry(article);
    parts.push(
      "<url>\n" +
        `  <loc>${SITE}/noticia/${escapeXml(article.slug)}</loc>\n` +
        `  <lastmod>${isoDay(article.updatedAt ?? article.publishedAt)}</lastmod>\n` +
        "  <changefreq>daily</changefreq>\n" +
        "  <priority>0.7</priority>\n" +
        video +
        "</url>"
    );
  }

  parts.push("</urlset>");
  return `${parts.join("\n")}\n`;
};

export function registerSitemapRoute(app: Express) {
  app.get("/sitemap.xml", async (_req: Request, res: Response) => {
    try {
      // Capped because a sitemap file may hold at most 50,000 URLs; the newsroom
      // is nowhere near that, and the cap keeps the query bounded regardless.
      const rows = await listPublishedArticles({ limit: 5000, orderBy: "date" });
      res.type("application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=1800");
      res.send(buildSitemap(rows as SitemapArticle[]));
    } catch (error) {
      console.error("[sitemap] No se pudo generar:", error);
      res.status(500).type("text/plain").send("sitemap unavailable");
    }
  });
}
