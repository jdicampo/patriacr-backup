/**
 * Regression tests for the bug that made a perfectly legible screenshot come
 * back as "no se pudo leer texto noticioso": storage paths were handed to the
 * model provider as site-relative URLs it could never fetch.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const signedUrl = vi.fn();

vi.mock("./storage", () => ({
  storageGetSignedUrl: (key: string) => signedUrl(key),
}));

import {
  isAbsoluteUrl,
  isDataUrl,
  storageKeyOf,
  resolveModelMediaUrl,
} from "./mediaUrl";

describe("clasificacion de URLs", () => {
  it("reconoce URLs absolutas", () => {
    expect(isAbsoluteUrl("https://crhoy.com/nota")).toBe(true);
    expect(isAbsoluteUrl("http://crhoy.com/nota")).toBe(true);
    expect(isAbsoluteUrl("/manus-storage/a.png")).toBe(false);
  });

  it("reconoce data URLs", () => {
    expect(isDataUrl("data:image/png;base64,AAAA")).toBe(true);
    expect(isDataUrl("https://x.com/a.png")).toBe(false);
  });

  it("extrae la clave de una ruta de almacenamiento", () => {
    expect(storageKeyOf("/manus-storage/crearnoticia/fuente/a.png")).toBe(
      "crearnoticia/fuente/a.png"
    );
    expect(storageKeyOf("/manus-storage/a.png?v=2")).toBe("a.png");
    expect(storageKeyOf("/otro/a.png")).toBeUndefined();
    expect(storageKeyOf("/manus-storage/")).toBeUndefined();
  });
});

describe("resolveModelMediaUrl", () => {
  beforeEach(() => {
    signedUrl.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("firma las rutas de almacenamiento", async () => {
    signedUrl.mockResolvedValue("https://cdn.example.com/a.png?Expires=1");
    const url = await resolveModelMediaUrl("/manus-storage/fuente/a.png");
    expect(url).toBe("https://cdn.example.com/a.png?Expires=1");
    expect(signedUrl).toHaveBeenCalledWith("fuente/a.png");
  });

  it("deja pasar URLs absolutas sin firmar", async () => {
    const url = await resolveModelMediaUrl("https://crhoy.com/foto.jpg");
    expect(url).toBe("https://crhoy.com/foto.jpg");
    expect(signedUrl).not.toHaveBeenCalled();
  });

  it("deja pasar data URLs sin firmar", async () => {
    const url = await resolveModelMediaUrl("data:image/png;base64,AAAA");
    expect(url).toBe("data:image/png;base64,AAAA");
    expect(signedUrl).not.toHaveBeenCalled();
  });

  it("devuelve undefined cuando la firma falla, para que el llamador reporte un fallo real", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    signedUrl.mockRejectedValue(new Error("sin permiso"));
    expect(await resolveModelMediaUrl("/manus-storage/a.png")).toBeUndefined();
  });

  it("rechaza una firma que sigue siendo relativa", async () => {
    signedUrl.mockResolvedValue("/manus-storage/a.png");
    expect(await resolveModelMediaUrl("/manus-storage/a.png")).toBeUndefined();
  });

  it("ignora entradas vacias", async () => {
    expect(await resolveModelMediaUrl("")).toBeUndefined();
    expect(await resolveModelMediaUrl("   ")).toBeUndefined();
  });
});
