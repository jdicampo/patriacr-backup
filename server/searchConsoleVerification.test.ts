import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("verificación de Google Search Console", () => {
  it("expone la etiqueta HTML de verificación en el documento público", () => {
    const html = readFileSync(resolve(process.cwd(), "client/index.html"), "utf8");

    expect(html).toMatch(
      /<meta\s+name="google-site-verification"\s+content="PNyIK3GJDLafM6N1Ptth0EuL-D80Lp6I7tU-K3MwIuM"\s*\/>/
    );
  });
});
