import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isEditorEmail, normalizeEmail } from "../shared/editorAccess";

const schema = readFileSync("drizzle/schema.ts", "utf8");
const db = readFileSync("server/newsroomDb.ts", "utf8");
const admin = readFileSync("server/routers/admin.ts", "utf8");
const list = readFileSync("client/src/pages/admin/ArticleList.tsx", "utf8");
const editor = readFileSync("client/src/pages/admin/ArticleEditor.tsx", "utf8");
const reviewQueue = readFileSync("client/src/pages/admin/ReviewQueue.tsx", "utf8");
const selector = readFileSync(
  "client/src/components/admin/EditorialAssigneeSelect.tsx",
  "utf8"
);

describe("asignación editorial por correo", () => {
  it("persiste responsable y fecha de asignación sin tocar los permisos", () => {
    expect(schema).toContain(
      'assignedToEmail: varchar("assignedToEmail", { length: 320 })'
    );
    expect(schema).toContain('assignedAt: timestamp("assignedAt")');
    expect(admin).toContain("setAssignee: adminProcedure");
    expect(admin).toContain(
      "assignedToEmail: z.string().email().max(320).nullable()"
    );
  });

  it("solo permite asignar correos ya autorizados y normaliza la entrada", () => {
    expect(normalizeEmail("  NTPA0218@Gmail.com ")).toBe("ntpa0218@gmail.com");
    expect(isEditorEmail("ntpa0218@gmail.com")).toBe(true);
    expect(isEditorEmail("no-autorizado@example.com")).toBe(false);
    expect(admin).toContain("isEditorialAssigneeEmail(normalized)");
    expect(admin).toContain("La asignación no otorga permisos de acceso.");
  });

  it("combina la lista autorizada con administradores existentes sin alterar sus roles", () => {
    expect(db).toContain("EDITOR_EMAILS");
    expect(db).toContain('.where(eq(users.role, "admin"))');
    const assignmentHelpers = db.slice(
      db.indexOf("export async function listEditorialAssignees"),
      db.indexOf("export async function listArticlesForAdmin")
    );
    expect(assignmentHelpers).not.toContain("update(users)");
    expect(assignmentHelpers).not.toContain("set({ role");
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

  it("ofrece un selector reutilizable para asignar y limpiar desde el listado y el editor", () => {
    expect(selector).toContain(
      'export const UNASSIGNED_EDITOR = "__unassigned__"'
    );
    expect(selector).toContain(
      "<SelectItem value={UNASSIGNED_EDITOR}>Sin asignar</SelectItem>"
    );
    expect(list).toContain("<EditorialAssigneeSelect");
    expect(list).toContain("setArticleAssignee.mutate");
    expect(editor).toContain("<EditorialAssigneeSelect");
    expect(editor).toContain("assignedToEmail: form.assignedToEmail");
    expect(reviewQueue).toContain("<EditorialAssigneeSelect");
    expect(reviewQueue).toContain("setAssignee.mutate");
  });
});
