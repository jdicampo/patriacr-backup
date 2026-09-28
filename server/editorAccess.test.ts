import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeEmail } from "../shared/editorAccess";

const schema = readFileSync("drizzle/schema.ts", "utf8");
const db = readFileSync("server/db.ts", "utf8");
const newsroomDb = readFileSync("server/newsroomDb.ts", "utf8");
const trpc = readFileSync("server/_core/trpc.ts", "utf8");
const editorRouter = readFileSync("server/routers/editor.ts", "utf8");
const settings = readFileSync("client/src/pages/admin/Settings.tsx", "utf8");
const shell = readFileSync(
  "client/src/components/admin/AdminShell.tsx",
  "utf8"
);
const assignedNotes = readFileSync(
  "client/src/pages/editor/AssignedNotes.tsx",
  "utf8"
);

const upsertBlock = db.slice(
  db.indexOf("export async function upsertUser"),
  db.indexOf("export async function getUserByOpenId")
);

describe("equipo editorial con acceso restringido", () => {
  it("normaliza los correos antes de persistirlos o compararlos", () => {
    expect(normalizeEmail("  Editor@Correo.COM ")).toBe("editor@correo.com");
    expect(normalizeEmail(null)).toBe("");
  });

  it("define el rol editor y una lista de acceso gestionada en la base", () => {
    expect(schema).toContain('mysqlEnum("role", ["user", "editor", "admin"])');
    expect(schema).toContain('mysqlTable("editorialAccess"');
    expect(schema).toContain(
      'email: varchar("email", { length: 320 }).notNull().unique()'
    );
  });

  it("promueve a editor solo a un correo registrado y revoca solo ese rol", () => {
    expect(upsertBlock).toContain("await isEditorialEmailAllowed(user.email)");
    expect(upsertBlock).toContain('values.role = "editor"');
    expect(db).toContain("export async function addEditorialAccess");
    expect(db).toContain("export async function removeEditorialAccess");
    expect(db).toContain('eq(users.role, "editor")');
    expect(db).not.toContain('set({ role: "user" }).where(eq(users.email');
  });

  it("expone la administración de correos únicamente a administradores", () => {
    expect(settings).toContain("Equipo editorial");
    expect(settings).toContain("trpc.admin.addTeamMember.useMutation");
    expect(settings).toContain("trpc.admin.removeTeamMember.useMutation");
    expect(shell).toContain('user?.role === "editor" ? EDITOR_NAV : ADMIN_NAV');
    expect(shell).toContain("Vista restringida");
  });

  it("hace que cada consulta del editor derive el correo de su sesión", () => {
    expect(trpc).toContain("export const editorProcedure");
    expect(editorRouter).toContain("getEditorEmail(ctx.user.email)");
    expect(editorRouter).toContain("const normalized = normalizeEmail(email)");
    expect(editorRouter).toContain("listArticlesAssignedToEditor");
    expect(newsroomDb).toContain("eq(articles.assignedToEmail, email)");
    expect(editorRouter).toContain("Esta nota no está asignada a su cuenta.");
    expect(editorRouter).not.toContain("listArticlesForAdmin");
    expect(assignedNotes).toContain("trpc.editor.assignedArticles.useQuery");
  });
});
