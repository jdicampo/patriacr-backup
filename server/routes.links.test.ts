import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guards against dead navigation links: every static `href="/dashboard/..."`
 * written in the client must match a route registered in App.tsx. A mismatch
 * used to send editors to the 404 page (e.g. /dashboard/ajustes vs
 * /dashboard/configuracion).
 */
const CLIENT_SRC = join(process.cwd(), "client", "src");

function collectTsx(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) collectTsx(full, acc);
    else if (entry.endsWith(".tsx")) acc.push(full);
  }
  return acc;
}

const registeredRoutes = (() => {
  const app = readFileSync(join(CLIENT_SRC, "App.tsx"), "utf8");
  return new Set([...app.matchAll(/path="([^"]+)"/g)].map(match => match[1]));
})();

/** Static dashboard hrefs, skipping template literals with interpolation. */
const dashboardHrefs = (() => {
  const found = new Set<string>();
  for (const file of collectTsx(CLIENT_SRC)) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/href="(\/dashboard[^"]*)"/g)) {
      found.add(match[1]);
    }
  }
  return [...found];
})();

/** A static link may validly point at a parameterized route, such as :id. */
const matchesRegisteredRoute = (href: string) =>
  [...registeredRoutes].some(route => {
    const pattern = `^${route.replace(/:[^/]+/g, "[^/]+")}$`;
    return new RegExp(pattern).test(href);
  });

describe("dashboard navigation links", () => {
  it("registers the routes the sidebar and pages link to", () => {
    expect(registeredRoutes.has("/dashboard")).toBe(true);
    expect(registeredRoutes.has("/dashboard/configuracion")).toBe(true);
    expect(registeredRoutes.has("/dashboard/noticias/nueva")).toBe(true);
    expect(registeredRoutes.has("/dashboard/noticias/:id")).toBe(true);
    expect(registeredRoutes.has("/dashboard/mis-notas/:id")).toBe(true);
  });

  it("has no static dashboard href pointing at a missing route", () => {
    const broken = dashboardHrefs.filter(href => !matchesRegisteredRoute(href));
    expect(broken).toEqual([]);
  });

  it("finds dashboard links to check", () => {
    expect(dashboardHrefs.length).toBeGreaterThan(5);
  });

  it("no longer references the retired editor routes", () => {
    for (const file of collectTsx(CLIENT_SRC)) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toContain("/dashboard/editar/");
      expect(source).not.toContain('"/dashboard/nueva"');
      expect(source).not.toContain('"/dashboard/ajustes"');
    }
  });
});
