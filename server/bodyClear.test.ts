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
  describe(`borrar cuerpo · ${name}`, () => {
    it("muestra una confirmación antes de limpiar el cuerpo", () => {
      expect(source).toContain("<AlertDialog>");
      expect(source).toContain("¿Borrar el cuerpo de la nota?");
      expect(source).toContain("Esta acción no se puede deshacer.");
      expect(source).toContain(
        "<AlertDialogCancel>Cancelar</AlertDialogCancel>"
      );
    });

    it("limpia solo el cuerpo en memoria y avisa que falta guardar", () => {
      expect(source).toContain("Borrar cuerpo");
      expect(source).toContain("disabled={!form.body.trim()}");
      expect(source).toContain('update({ body: "" })');
      expect(source).toContain("Cuerpo borrado. Recuerde guardar la nota.");
    });
  });
}
