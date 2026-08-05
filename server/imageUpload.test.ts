/**
 * Covers the validation that guards the editor's image upload.
 *
 * The declared MIME type comes from the browser and is trivially forged, so the
 * bytes themselves decide the format. These tests use real file signatures rather
 * than fixtures, which keeps them readable and independent of any sample data.
 */
import { describe, expect, it } from "vitest";

import {
  buildImageKey,
  decodedByteLength,
  detectImageType,
  IMAGE_ERROR_MESSAGES,
  isAllowedImageType,
  MAX_IMAGE_BYTES,
  stripDataUrlPrefix,
  validateImagePayload,
} from "./imageUpload";

/** Minimal byte sequences that carry each format's magic number. */
const header = (bytes: number[]) => {
  const buffer = Buffer.alloc(32);
  bytes.forEach((value, index) => (buffer[index] = value));
  return buffer;
};

const JPEG = header([0xff, 0xd8, 0xff, 0xe0]);
const PNG = header([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GIF = header([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const WEBP = header([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe("deteccion del formato por los bytes del archivo", () => {
  it("reconoce los cuatro formatos admitidos", () => {
    expect(detectImageType(JPEG)).toBe("image/jpeg");
    expect(detectImageType(PNG)).toBe("image/png");
    expect(detectImageType(GIF)).toBe("image/gif");
    expect(detectImageType(WEBP)).toBe("image/webp");
  });

  it("rechaza contenido que no es una imagen", () => {
    expect(detectImageType(Buffer.from("#!/bin/sh\necho hola\n"))).toBeNull();
    expect(detectImageType(header([0x4d, 0x5a]))).toBeNull(); // ejecutable
  });

  it("no se cae con archivos mas cortos que la firma", () => {
    expect(detectImageType(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });
});

describe("prefijo data: del FileReader", () => {
  it("lo quita para quedarse con el base64", () => {
    expect(stripDataUrlPrefix("data:image/png;base64,QUJD")).toBe("QUJD");
    expect(stripDataUrlPrefix("data:image/jpeg;charset=utf-8;base64,QUJD")).toBe(
      "QUJD"
    );
  });

  it("deja intacto el base64 que llega sin prefijo", () => {
    expect(stripDataUrlPrefix("QUJD")).toBe("QUJD");
  });
});

describe("tamano decodificado", () => {
  it("calcula el peso real sin construir el buffer", () => {
    // "AAAA" -> 3 bytes; el relleno resta.
    expect(decodedByteLength("AAAA")).toBe(3);
    expect(decodedByteLength("AAA=")).toBe(2);
    expect(decodedByteLength("AA==")).toBe(1);
    expect(decodedByteLength("")).toBe(0);
  });

  it("ignora saltos de linea, que el navegador a veces intercala", () => {
    expect(decodedByteLength("AAAA\nAAAA")).toBe(6);
  });
});

describe("validacion de la carga completa", () => {
  it("acepta un JPEG con su prefijo data:", () => {
    const payload = `data:image/jpeg;base64,${JPEG.toString("base64")}`;
    const result = validateImagePayload(payload, "image/jpeg");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.type).toBe("image/jpeg");
  });

  it("confia en los bytes cuando el navegador declara mal el tipo", () => {
    // A JPEG announced as PNG is stored as a JPEG instead of being rejected.
    const result = validateImagePayload(JPEG.toString("base64"), "image/png");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.type).toBe("image/jpeg");
  });

  it("rechaza un archivo que no es imagen aunque diga que lo es", () => {
    const script = Buffer.from("#!/bin/sh\nrm -rf /\n").toString("base64");
    const result = validateImagePayload(script, "image/png");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("not_an_image");
  });

  it("rechaza formatos fuera de la lista", () => {
    const result = validateImagePayload(PNG.toString("base64"), "image/tiff");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("unsupported_type");
  });

  it("rechaza la carga vacia", () => {
    expect(validateImagePayload("", "image/png")).toEqual({
      ok: false,
      error: "empty",
    });
    expect(validateImagePayload("data:image/png;base64,", "image/png")).toEqual({
      ok: false,
      error: "empty",
    });
  });

  it("rechaza lo que excede el tope antes de decodificarlo", () => {
    // Padded past the ceiling without ever allocating that many real bytes.
    const oversized = "A".repeat(Math.ceil((MAX_IMAGE_BYTES + 1024) / 3) * 4);
    const result = validateImagePayload(oversized, "image/png");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("too_large");
  });

  it("cada rechazo tiene un mensaje que el editor puede accionar", () => {
    for (const message of Object.values(IMAGE_ERROR_MESSAGES)) {
      expect(message.length).toBeGreaterThan(20);
    }
    expect(IMAGE_ERROR_MESSAGES.too_large).toContain("8 MB");
    expect(IMAGE_ERROR_MESSAGES.unsupported_type).toContain("JPG");
  });
});

describe("clave de almacenamiento", () => {
  it("agrupa por fecha y nota, con la extension correcta", () => {
    const key = buildImageKey("image/jpeg", 3570002);
    expect(key).toMatch(/^portadas\/\d{4}-\d{2}-\d{2}\/nota-3570002\.jpg$/);
  });

  it("funciona tambien cuando la nota aun no existe", () => {
    expect(buildImageKey("image/webp")).toMatch(
      /^portadas\/\d{4}-\d{2}-\d{2}\/sin-nota\.webp$/
    );
  });

  it("la lista de tipos admitidos es la que valida el guardia", () => {
    expect(isAllowedImageType("image/png")).toBe(true);
    expect(isAllowedImageType("image/svg+xml")).toBe(false);
    expect(isAllowedImageType("application/pdf")).toBe(false);
  });
});
