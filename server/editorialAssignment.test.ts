import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeEmail } from "../shared/editorAccess";

const schema = readFileSync("drizzle/schema.ts", "utf8");
const db = readFileSync("server/newsroomDb.ts", "utf8");
const admin = readFileSync("server/routers/admin.ts", "utf8");
const list = readFileSync("client/src/pages/admin/ArticleList.tsx", "utf8");
const editor = readFileSync("client/src/pages/admin/ArticleEditor.tsx", "utf8");
const reviewQueue = readFileSync(
  "client/src/pages/admin/ReviewQueue.tsx",
  "utf8"
);
const selector = readFileSync(
  "client/src/components/admin/EditorialAssigneeSelect.tsx",
  "utf8"
);

describe("asignación editorial por correo", () => {
  it("persiste responsable y fecha de asignación", () => {
    expect(schema).toContain(
      'assignedToEmail: varchar("assignedToEmail", { length: 320 })'
    );
    expect(schema).toContain('assignedAt: timestamp("assignedAt")');
    expect(admin).toContain("setAssignee: adminProcedure");
    expect(admin).toContain(
      "assignedToEmail: z.string().email().max(320).nullable()"
    );
  });

  it("solo permite asignar integrantes del equipo gestionado y normaliza la entrada", () => {
    expect(normalizeEmail("  EDITOR@Correo.com ")).toBe("editor@correo.com");
    expect(admin).toContain("isEditorialAssigneeEmail(normalized)");
    expect(db).toContain("return listEditorialTeam();");
  });

  it("admite filtrar por responsable o por notas sin asignar", () => {
    expect(db).toContain("assignee?: string;");
    expect(db).toContain("unassigned?: boolean;");
    expect(db).toContain(
      "eq(articles.assignedToEmail, normalizeEmail(assignee))"
    );
    expect(db).toContain("isNull(articles.assignedToEmail)");
    expect(list).toContain('value="unassigned"');
    expect(list).toContain("setAssigneeFilter");
  });

  it("ofrece un selector reutilizable para asignar y limpiar desde los paneles administrativos", () => {
    expect(selector).toContain(
      'export const UNASSIGNED_EDITOR = "__unassigned__"'
    );
    expect(selector).toContain(
      "<SelectItem value={UNASSIGNED_EDITOR}>Sin asignar</SelectItem>"
    );
    expect(list).toContain("Asignar responsable");
    expect(list).toContain("setArticleAssignee.mutate");
    expect(editor).toContain("<EditorialAssigneeSelect");
    expect(editor).toContain("assignedToEmail: form.assignedToEmail");
    expect(reviewQueue).toContain("<EditorialAssigneeSelect");
    expect(reviewQueue).toContain("setAssignee.mutate");
  });
});
