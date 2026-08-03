import type { Express, Request, Response } from "express";

/**
 * Plain-text files that crawlers fetch from the site root.
 *
 * These are registered as explicit Express routes instead of relying on the
 * static-file middleware: in the deployed environment the SPA catch-all can
 * answer `/ads.txt` with `index.html`, which makes the Google AdSense crawler
 * report the site as unverified. An explicit handler removes that ambiguity and
 * guarantees the correct `text/plain` content type.
 */
const ADS_TXT = "google.com, pub-3027867043533831, DIRECT, f08c47fec0942fa0\n";

const ROBOTS_TXT = [
  "User-agent: *",
  "Allow: /",
  "Disallow: /admin",
  "",
  "Sitemap: https://patriacr.com/sitemap.xml",
  "",
].join("\n");

function sendText(res: Response, body: string) {
  res.type("text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(body);
}

export function registerWellKnownRoutes(app: Express) {
  app.get("/ads.txt", (_req: Request, res: Response) => {
    sendText(res, ADS_TXT);
  });

  app.get("/app-ads.txt", (_req: Request, res: Response) => {
    sendText(res, ADS_TXT);
  });

  app.get("/robots.txt", (_req: Request, res: Response) => {
    sendText(res, ROBOTS_TXT);
  });
}
