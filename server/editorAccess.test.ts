/**
 * La lista de editores es el unico camino para entrar al panel de redaccion,
 * asi que conviene fijar su comportamiento: quien esta dentro, quien queda
 * fuera y que la comparacion no dependa de mayusculas ni de espacios sobrantes.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EDITOR_EMAILS,
  isEditorEmail,
  normalizeEmail,
} from "../shared/editorAccess";

describe("lista de editores autorizados", () => {
  it("incluye al propietario y al editor recien habilitado", () => {
    expect(isEditorEmail("diegommacr@gmail.com")).toBe(true);
    expect(isEditorEmail("ntpa0218@gmail.com")).toBe(true);
  });

  it("ignora mayusculas y espacios alrededor del correo", () => {
    expect(isEditorEmail("  NTPA0218@Gmail.com  ")).toBe(true);
    expect(normalizeEmail(" Diego@Example.COM ")).toBe("diego@example.com");
  });

  it("rechaza correos ajenos y valores vacios", () => {
    expect(isEditorEmail("otra.persona@gmail.com")).toBe(false);
    expect(isEditorEmail("")).toBe(false);
    expect(isEditorEmail(null)).toBe(false);
    expect(isEditorEmail(undefined)).toBe(false);
  });

  it("no acepta coincidencias parciales del correo autorizado", () => {
    expect(isEditorEmail("ntpa0218@gmail.com.mx")).toBe(false);
    expect(isEditorEmail("xntpa0218@gmail.com")).toBe(false);
  });

  it("mantiene la lista sin duplicados ni entradas vacias", () => {
    const normalized = EDITOR_EMAILS.map(normalizeEmail);
    expect(new Set(normalized).size).toBe(normalized.length);
    normalized.forEach(email => expect(email).toContain("@"));
  });

  it("la promocion a admin esta conectada al inicio de sesion", () => {
    const dbSource = readFileSync(join(__dirname, "db.ts"), "utf8");
    expect(dbSource).toContain("isEditorEmail(user.email)");
    // La promocion debe ocurrir en el upsert que corre en cada ingreso.
    const upsertStart = dbSource.indexOf("export async function upsertUser");
    const upsertEnd = dbSource.indexOf("export async function getUserByOpenId");
    const upsertBlock = dbSource.slice(upsertStart, upsertEnd);
    expect(upsertBlock).toContain("isEditorEmail(user.email)");
  });
});
