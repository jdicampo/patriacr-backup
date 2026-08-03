import { describe, expect, it } from "vitest";
import express from "express";
import { registerWellKnownRoutes } from "./wellKnown";

/** Boots a throwaway Express app that mimics the production route order. */
async function withServer(
  run: (baseUrl: string) => Promise<void>
): Promise<void> {
  const app = express();
  registerWellKnownRoutes(app);
  // Stand-in for the SPA catch-all that must never win over the routes above.
  app.use("*", (_req, res) => res.type("html").send("<!doctype html><html>"));

  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Failed to bind test server");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

describe("crawler text files", () => {
  it("serves ads.txt as plain text with the AdSense publisher line", async () => {
    await withServer(async baseUrl => {
      const res = await fetch(`${baseUrl}/ads.txt`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/plain");
      const body = await res.text();
      expect(body.trim()).toBe(
        "google.com, pub-3027867043533831, DIRECT, f08c47fec0942fa0"
      );
      expect(body).not.toContain("<!doctype html>");
    });
  });

  it("serves app-ads.txt with the same authorized line", async () => {
    await withServer(async baseUrl => {
      const res = await fetch(`${baseUrl}/app-ads.txt`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/plain");
      expect(await res.text()).toContain("pub-3027867043533831");
    });
  });

  it("serves robots.txt as plain text and keeps the admin area out", async () => {
    await withServer(async baseUrl => {
      const res = await fetch(`${baseUrl}/robots.txt`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/plain");
      const body = await res.text();
      expect(body).toContain("User-agent: *");
      expect(body).toContain("Disallow: /admin");
      expect(body).not.toContain("<!doctype html>");
    });
  });
});
