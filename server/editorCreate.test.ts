import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const editorRouter = readFileSync("server/routers/editor.ts", "utf8");
const editorPage = readFileSync(
  "client/src/pages/editor/EditorArticle.tsx",
  "utf8"
);
const assignedNotes = readFileSync(
  "client/src/pages/editor/AssignedNotes.tsx",
  "utf8"
);

describe("creación de notas por editores", () => {
  it("crea una nota manual propia en estado trabajada", () => {
    const createBlock = editorRouter.slice(
      editorRouter.indexOf("createArticle: editorProcedure"),
      editorRouter.indexOf("assignedArticles: editorProcedure")
    );
    expect(createBlock).toContain("insertArticle({");
    expect(createBlock).toContain('status: "trabajada"');
    expect(createBlock).toContain('origin: "manual"');
    expect(createBlock).toContain("assignedToEmail: email");
    expect(createBlock).toContain("assignedAt: new Date()");
    expect(createBlock).not.toContain('status: "published"');
  });

  it("mantiene trabajadas las notas asignadas que el editor guarda", () => {
    const saveBlock = editorRouter.slice(
      editorRouter.indexOf("saveArticle: editorProcedure"),
      editorRouter.lastIndexOf("})")
    );
    expect(saveBlock).toContain('status: "trabajada"');
  });

  it("expone una creación de nota dentro de la vista restringida", () => {
    expect(assignedNotes).toContain('href="/dashboard/mis-notas/nueva"');
    expect(assignedNotes).toContain("Nueva nota");
    expect(editorPage).toContain('const isCreate = id === "nueva"');
    expect(editorPage).toContain("trpc.editor.createArticle.useMutation");
    expect(editorPage).toContain("Nota creada y marcada como trabajada");
    expect(editorPage).toContain("SECTION_LIST.map");
  });
});
