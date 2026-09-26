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
  describe(`copiar prompt y cuerpo · ${name}`, () => {
    it("antepone el prompt editorial al cuerpo no vacío de la nota", () => {
      expect(source).toContain(
        "Crea nota original que tenga titulo, descripcion o entradilla"
      );
      expect(source).toContain("const body = form.body.trim()");
      expect(source).toContain("Primero escriba el cuerpo de la nota");
      expect(source).toContain("await navigator.clipboard.writeText(`${");
      expect(source).toContain(
        "Prompt y cuerpo de la nota copiados al portapapeles"
      );
    });

    it("mantiene el botón junto a la descripción, pero no copia la entradilla", () => {
      expect(source).toContain("Copiar prompt y cuerpo");
      expect(source).toContain("disabled={!form.body.trim()}");
      expect(source).toContain("onClick={copyPromptAndBody}");
      expect(source).not.toContain("const text = form.description.trim()");
    });
  });
}
