import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const adminEditor = readFileSync(
  "client/src/pages/admin/ArticleEditor.tsx",
  "utf8"
);
const assignedEditor = readFileSync(
  "client/src/pages/editor/EditorArticle.tsx",
  "utf8"
);

for (const [name, source] of [
  ["editor administrativo", adminEditor],
  ["editor asignado", assignedEditor],
] as const) {
  describe(`copiar descripción · ${name}`, () => {
    it("copia únicamente la descripción no vacía y confirma el resultado", () => {
      expect(source).toContain("const copyDescription = async () =>");
      expect(source).toContain("const text = form.description.trim()");
      expect(source).toContain("await navigator.clipboard.writeText(text)");
      expect(source).toContain("Descripción copiada al portapapeles");
      expect(source).toContain("Primero escriba una descripción");
    });

    it("muestra un botón accesible junto al campo", () => {
      expect(source).toContain("Copiar descripción");
      expect(source).toContain("disabled={!form.description.trim()}");
      expect(source).toContain("onClick={copyDescription}");
    });
  });
}
