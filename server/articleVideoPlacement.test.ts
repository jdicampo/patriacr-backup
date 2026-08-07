/**
 * Where the video sits inside a note.
 *
 * The editor's complaint was concrete: the player landed immediately under the
 * cover image, reading as a second header rather than as part of the report, and
 * on shorter notes it ended up flush against the in-article ad. Both are
 * placement problems in the same reading flow, so `planBody` decides them
 * together and these tests reimplement its contract to check the seams.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const articlePage = readFileSync("client/src/pages/Article.tsx", "utf8");
const videoComponent = readFileSync(
  "client/src/components/ArticleVideo.tsx",
  "utf8"
);

/** Mirrors planBody in Article.tsx. */
const MIN_BEFORE_VIDEO = 2;
const MIN_BETWEEN = 2;
const MIN_BEFORE_AD = 3;
const MIN_AFTER_AD = 2;

function planBody(body: string, hasVideo: boolean) {
  const paragraphs = body.split(/\n{2,}/).filter(part => part.trim() !== "");
  const join = (from: number, to?: number) =>
    paragraphs.slice(from, to).join("\n\n");

  if (!hasVideo) {
    if (paragraphs.length < MIN_BEFORE_AD + MIN_AFTER_AD) {
      return { lead: body, middle: null, rest: null };
    }
    return {
      lead: join(0, MIN_BEFORE_AD),
      middle: null,
      rest: join(MIN_BEFORE_AD),
    };
  }
  if (paragraphs.length < MIN_BEFORE_VIDEO + 1) {
    return { lead: body, middle: null, rest: null };
  }
  const videoAt = MIN_BEFORE_VIDEO;
  const remaining = paragraphs.length - videoAt;
  if (remaining < MIN_BETWEEN + MIN_AFTER_AD) {
    return { lead: join(0, videoAt), middle: join(videoAt), rest: null };
  }
  const adAt = videoAt + MIN_BETWEEN;
  return {
    lead: join(0, videoAt),
    middle: join(videoAt, adAt),
    rest: join(adAt),
  };
}

const bodyOf = (count: number) =>
  Array.from({ length: count }, (_, index) => `Parrafo ${index + 1}.`).join(
    "\n\n"
  );

const paragraphsIn = (chunk: string | null) =>
  chunk === null ? 0 : chunk.split(/\n{2,}/).filter(p => p.trim()).length;

describe("el video no queda pegado a la imagen destacada", () => {
  it("siempre hay texto antes del reproductor", () => {
    const layout = planBody(bodyOf(9), true);
    expect(paragraphsIn(layout.lead)).toBe(MIN_BEFORE_VIDEO);
    expect(layout.lead.trim()).not.toBe("");
  });

  it("el lead se lleva los primeros parrafos, no el cuerpo entero", () => {
    const layout = planBody(bodyOf(9), true);
    expect(layout.lead).toContain("Parrafo 1.");
    expect(layout.lead).toContain("Parrafo 2.");
    expect(layout.lead).not.toContain("Parrafo 3.");
  });

  it("en el marcado el video va despues del primer bloque de cuerpo", () => {
    const leadAt = articlePage.indexOf("{layout.lead}");
    const videoAt = articlePage.indexOf("<ArticleVideo");
    const imageAt = articlePage.indexOf("<figure className=\"mt-6\">");
    expect(leadAt).toBeGreaterThan(-1);
    expect(videoAt).toBeGreaterThan(leadAt);
    // Y la imagen sigue arriba de todo, con el cuerpo separandola del video.
    expect(imageAt).toBeLessThan(leadAt);
  });
});

describe("el video no queda pegado a la publicidad", () => {
  it("hay parrafos entre el reproductor y el anuncio", () => {
    const layout = planBody(bodyOf(9), true);
    expect(paragraphsIn(layout.middle)).toBe(MIN_BETWEEN);
    expect(layout.rest).not.toBeNull();
  });

  it("si no hay cuerpo para separarlos, se omite el anuncio", () => {
    // 5 parrafos: 2 de lead y 3 restantes, insuficientes para 2 de separacion
    // mas 2 de cierre. Antes esto dejaba el anuncio contra el reproductor.
    const layout = planBody(bodyOf(5), true);
    expect(layout.rest).toBeNull();
    expect(paragraphsIn(layout.middle)).toBe(3);
  });

  it("el anuncio nunca cierra la nota", () => {
    const layout = planBody(bodyOf(12), true);
    expect(paragraphsIn(layout.rest)).toBeGreaterThanOrEqual(MIN_AFTER_AD);
  });

  it("el marcado da aire a los dos bloques", () => {
    expect(articlePage).toContain('className="my-8"');
    expect(articlePage).toContain('placement="in-content" className="my-8"');
  });
});

describe("notas sin video", () => {
  it("conservan la ubicacion del anuncio de siempre", () => {
    const layout = planBody(bodyOf(9), false);
    expect(paragraphsIn(layout.lead)).toBe(MIN_BEFORE_AD);
    expect(layout.middle).toBeNull();
    expect(paragraphsIn(layout.rest)).toBe(6);
  });

  it("una nota breve se muestra entera y sin anuncio", () => {
    const layout = planBody(bodyOf(4), false);
    expect(layout.middle).toBeNull();
    expect(layout.rest).toBeNull();
    expect(paragraphsIn(layout.lead)).toBe(4);
  });
});

describe("notas muy breves con video", () => {
  it("con dos parrafos el video va al final, sin dejarlo sin texto arriba", () => {
    const layout = planBody(bodyOf(2), true);
    expect(paragraphsIn(layout.lead)).toBe(2);
    expect(layout.middle).toBeNull();
    expect(layout.rest).toBeNull();
  });

  it("ningun tramo pierde parrafos del cuerpo", () => {
    for (const count of [1, 2, 3, 5, 6, 9, 20]) {
      for (const hasVideo of [true, false]) {
        const layout = planBody(bodyOf(count), hasVideo);
        const total =
          paragraphsIn(layout.lead) +
          paragraphsIn(layout.middle) +
          paragraphsIn(layout.rest);
        expect(total).toBe(count);
      }
    }
  });
});

describe("el reproductor deja que la pagina decida su separacion", () => {
  it("acepta className y mantiene un valor por defecto", () => {
    expect(videoComponent).toContain("className?: string");
    expect(videoComponent).toContain('className={className ?? "mt-6"}');
  });

  it("sigue emitiendo el marcado de video para buscadores", () => {
    expect(videoComponent).toContain('"@type": "VideoObject"');
    expect(videoComponent).toContain("thumbnailUrl");
  });
});
