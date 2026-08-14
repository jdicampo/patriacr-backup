/**
 * The editor supplies the photograph for every note.
 *
 * Two guarantees are checked here, because either one alone leaves a hole: the
 * newsroom must not illustrate anything on its own, and a note with no cover must
 * not be publishable. Without the second, the first would simply produce
 * uncovered notes on the front page.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONFIG_DEFAULTS, CONFIG_KEYS } from "../shared/sections";

const read = (path: string) => readFileSync(path, "utf8");
const newsroom = read("server/newsroom.ts");
const adminRouter = read("server/routers/admin.ts");
const crearNoticia = read("server/routers/crearNoticia.ts");
const reviewQueue = read("client/src/pages/admin/ReviewQueue.tsx");
const automation = read("client/src/pages/admin/Automation.tsx");
const createNews = read("client/src/pages/admin/CreateNews.tsx");
const scheduled = read("server/scheduled.ts");

/** Mirrors requireCoverToPublish in the admin router. */
const publishAllowed = (status: string, imageUrl: string | null) =>
  status !== "published" || (imageUrl ?? "").trim() !== "";

describe("la redaccion ya no ilustra por su cuenta", () => {
  it("la preferencia existe y viene apagada", () => {
    expect(CONFIG_KEYS.imageGenerationEnabled).toBe("imageGenerationEnabled");
    expect(CONFIG_DEFAULTS[CONFIG_KEYS.imageGenerationEnabled]).toBe("false");
  });

  it("la publicacion automatica tambien viene apagada", () => {
    // Toda nota espera al editor, que es quien pone la imagen.
    expect(CONFIG_DEFAULTS[CONFIG_KEYS.autoPublish]).toBe("false");
  });

  it("la corrida lee la preferencia en vez de ilustrar siempre", () => {
    expect(newsroom).toContain(
      '(config[CONFIG_KEYS.imageGenerationEnabled] ?? "false") === "true"'
    );
    // Y ya no fuerza `true` al pasar el valor a cada seccion.
    expect(newsroom).not.toContain("options.withImages ?? true");
  });

  it("el flujo desde enlace respeta la misma preferencia", () => {
    expect(crearNoticia).toContain("mayIllustrate");
    expect(crearNoticia).toContain("if (!imageUrl && mayIllustrate)");
  });

  it("es editable desde el panel y viaja al servidor", () => {
    expect(automation).toContain("imageGenerationEnabled: checked");
    expect(adminRouter).toContain(
      'imageGenerationEnabled: z.enum(["true", "false"]).optional()'
    );
  });
});

/**
 * The regression that mattered: the preference was read correctly, but the
 * scheduled round passed `withImages: true` explicitly, so every automatic note
 * kept being illustrated. Whoever CALLS the newsroom must not decide this.
 */
describe("ninguna corrida fuerza la ilustracion", () => {
  it("la corrida programada no pasa withImages", () => {
    expect(scheduled).not.toContain("withImages: true");
    expect(scheduled).not.toMatch(/withImages\s*:/);
  });

  it("la corrida manual del panel no impone un valor por omision", () => {
    // `.default(true)` reactivaba la ilustracion cuando la UI no mandaba el campo.
    expect(adminRouter).not.toContain("withImages: z.boolean().default(true)");
    expect(adminRouter).toContain("withImages: z.boolean().optional()");
  });

  it("y el interruptor de la corrida manual arranca apagado", () => {
    expect(automation).toContain("useState(false)");
  });

  it("solo runNewsroom decide, leyendo la configuracion", () => {
    // Un unico lugar resuelve el valor efectivo.
    const reads = newsroom.match(/CONFIG_KEYS\.imageGenerationEnabled/g) ?? [];
    expect(reads.length).toBe(1);
  });
});

describe("una nota sin imagen no se publica", () => {
  it("la corrida automatica la retiene aunque la verificacion pase", () => {
    expect(newsroom).toContain(
      "goLive && !truncated && !needsApproval && Boolean(cover)"
    );
  });

  it("el flujo desde enlace la retiene aunque el editor pida publicar", () => {
    expect(crearNoticia).toContain(
      "input.publicar && !needsApproval && Boolean(imageUrl)"
    );
  });

  it("y explica en la cola por que quedo esperando", () => {
    expect(newsroom).toContain("Falta la imagen: subala antes de publicar.");
    expect(crearNoticia).toContain("Falta la imagen: subala antes de publicar.");
  });

  it("el servidor rechaza aprobar sin portada", () => {
    expect(publishAllowed("published", null)).toBe(false);
    expect(publishAllowed("published", "")).toBe(false);
    expect(publishAllowed("published", "   ")).toBe(false);
    expect(publishAllowed("published", "/manus-storage/a.jpg")).toBe(true);
  });

  it("descartar o dejar pendiente sigue permitido sin imagen", () => {
    // La guarda solo aplica al publicar; retener o descartar debe seguir libre.
    expect(publishAllowed("pending", null)).toBe(true);
    expect(publishAllowed("rejected", null)).toBe(true);
  });

  it("la guarda cubre los tres caminos que publican", () => {
    expect(adminRouter).toContain("function requireCoverToPublish");
    // updateArticle, setStatus y el aprobar en lote.
    const calls = adminRouter.match(/requireCoverToPublish\(/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(3);
    expect(adminRouter).toContain('if ((item.imageUrl ?? "").trim() === "")');
  });

  it("exige las tres variantes WebP antes de publicar", () => {
    expect(adminRouter).toContain("function requiredImageVariantsForPublication");
    expect(adminRouter).toContain("hasAllImageVariants");
    expect(adminRouter).toContain("imageCardUrl");
    expect(adminRouter).toContain("imageHeroUrl");
    expect(adminRouter).toContain("imageMobileUrl");
    expect(adminRouter).toContain("No se pudo optimizar la portada");
  });

  it("la publicación directa, el cambio de estado y la tanda comparten la puerta de variantes", () => {
    const calls = adminRouter.match(/requiredImageVariantsForPublication\(/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(4);
  });

  it("al editar se mira la portada con la que quedara la fila", () => {
    // Borrar la imagen y publicar en el mismo guardado tambien debe fallar.
    expect(adminRouter).toContain("input.imageUrl !== undefined");
    expect(adminRouter).toContain("existing.imageUrl");
  });

  it("el aprobar en lote salta las notas sin imagen sin abortar la tanda", () => {
    expect(adminRouter).toContain("sinImagen += 1");
    expect(adminRouter).toContain("continue;");
    expect(adminRouter).toContain("return { approved, sinImagen }");
  });
});

describe("el panel dice que hacer", () => {
  it("la cola invita a subir la imagen desde el hueco de la portada", () => {
    expect(reviewQueue).toContain("Subir la imagen");
    expect(reviewQueue).toContain("ImagePlus");
  });

  it("el boton de publicar queda inhabilitado sin imagen", () => {
    expect(reviewQueue).toContain("setStatus.isPending || !item.imageUrl");
    expect(reviewQueue).toContain(
      "Suba la imagen relacionada antes de publicar"
    );
  });

  it("el error del servidor se muestra tal cual, no como fallo genérico", () => {
    expect(reviewQueue).toContain(
      'error.message || "No se pudo actualizar la nota"'
    );
  });

  it("la tanda informa cuantas quedaron esperando imagen", () => {
    expect(reviewQueue).toContain("result.sinImagen");
    expect(reviewQueue).toContain("en espera de imagen");
  });

  it("crear desde enlace avisa que falta la imagen", () => {
    expect(createNews).toContain("Falta la imagen de la nota.");
    expect(createNews).toContain("heldForImage");
  });

  it("y no promete publicacion cuando el servidor retuvo la nota", () => {
    expect(createNews).toContain('result.status === "published"');
  });
});
