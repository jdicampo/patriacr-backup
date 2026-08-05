/**
 * Behaviour of the Graph API client under failure, which is where distribution
 * actually breaks. Two invariants matter most: a post that is already public is
 * never reported as failed just because its link comment failed, and every Meta
 * error reaching the panel is readable by an editor.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("./_core/env", () => ({
  ENV: { metaPageId: "", metaPageToken: "", metaIgId: "" },
}));

import { publishToFacebook, publishToInstagram } from "./socialMeta";

const credentials = {
  pageId: "1626707244243538",
  pageToken: "token-de-pagina",
  igId: "17841400000000000",
};

const photo = {
  bytes: Buffer.from("imagen-de-prueba"),
  contentType: "image/jpeg",
  filename: "nota.jpg",
};

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200 });

const fail = (body: unknown, status = 400) =>
  new Response(JSON.stringify(body), { status });

const tokenCaducado = {
  error: {
    message: "Error validating access token: Session has expired",
    code: 190,
    error_subcode: 463,
  },
};

const faltaPermiso = {
  error: {
    message: "(#200) requires pages_manage_engagement permission",
    code: 200,
  },
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Path each call went to, so ordering assertions read clearly. */
const calledPaths = () =>
  fetchMock.mock.calls.map(call => String(call[0]).split("/v21.0/")[1]);

describe("publishToFacebook", () => {
  it("publica la foto y deja el enlace en el primer comentario", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ id: "foto1", post_id: "1626707244_9001" }))
      .mockResolvedValueOnce(ok({ id: "comentario1" }));

    const result = await publishToFacebook({
      credentials,
      caption: "Texto de la publicación",
      photo,
      linkUrl: "https://patriacr.com/noticia/ejemplo",
    });

    expect(result).toEqual({
      postId: "1626707244_9001",
      commentId: "comentario1",
      commentPosted: true,
    });
    expect(calledPaths()).toEqual([
      "1626707244243538/photos",
      "1626707244_9001/comments",
    ]);
  });

  it("prefiere post_id sobre id, porque el comentario debe ir al post", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ id: "nodo-de-foto", post_id: "pagina_777" }))
      .mockResolvedValueOnce(ok({ id: "c2" }));

    const result = await publishToFacebook({
      credentials,
      caption: "Texto",
      photo,
      linkUrl: "https://patriacr.com/noticia/otra",
    });

    expect(result.postId).toBe("pagina_777");
    expect(calledPaths()[1]).toBe("pagina_777/comments");
  });

  it("envía la imagen como bytes, no como enlace que puede caducar", async () => {
    fetchMock.mockResolvedValueOnce(ok({ post_id: "pagina_1" }));

    await publishToFacebook({ credentials, caption: "Texto", photo });

    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("source")).toBeInstanceOf(Blob);
    expect(body.get("caption")).toBe("Texto");
    expect(body.get("published")).toBe("true");
  });

  it("no da por fallida la publicación cuando solo falla el comentario", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ post_id: "pagina_2" }))
      .mockResolvedValueOnce(fail(faltaPermiso, 403));

    const result = await publishToFacebook({
      credentials,
      caption: "Texto",
      photo,
      linkUrl: "https://patriacr.com/noticia/tercera",
    });

    expect(result.postId).toBe("pagina_2");
    expect(result.commentPosted).toBe(false);
    expect(result.commentError).toContain("pages_manage_engagement");
    expect(result.commentError).toContain("código 200");
  });

  it("traduce el token caducado a un mensaje accionable", async () => {
    fetchMock.mockResolvedValueOnce(fail(tokenCaducado, 401));

    await expect(
      publishToFacebook({ credentials, caption: "Texto", photo })
    ).rejects.toThrow(/caduc/i);
  });

  it("incluye el subcódigo cuando Meta lo envía", async () => {
    fetchMock.mockResolvedValueOnce(fail(tokenCaducado, 401));

    await expect(
      publishToFacebook({ credentials, caption: "Texto", photo })
    ).rejects.toThrow(/código 190\/463/);
  });

  it("no llama a la API cuando faltan credenciales", async () => {
    await expect(
      publishToFacebook({
        credentials: { pageId: "", pageToken: "", igId: "" },
        caption: "Texto",
        photo,
      })
    ).rejects.toThrow(/META_PAGE_ID/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("avisa cuando Meta responde sin identificador de publicación", async () => {
    fetchMock.mockResolvedValueOnce(ok({}));

    await expect(
      publishToFacebook({ credentials, caption: "Texto", photo })
    ).rejects.toThrow(/identificador/i);
  });

  it("sobrevive a una respuesta de error que no es JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("<html>502 Bad Gateway</html>", { status: 502 })
    );

    await expect(
      publishToFacebook({ credentials, caption: "Texto", photo })
    ).rejects.toThrow(/502/);
  });

  it("omite el comentario cuando no hay enlace que publicar", async () => {
    fetchMock.mockResolvedValueOnce(ok({ post_id: "pagina_3" }));

    const result = await publishToFacebook({
      credentials,
      caption: "Texto",
      photo,
    });

    expect(result.commentPosted).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("publishToInstagram", () => {
  it("crea el contenedor, publica y comenta el enlace", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ id: "contenedor1" }))
      .mockResolvedValueOnce(ok({ id: "ig_post_1" }))
      .mockResolvedValueOnce(ok({ id: "ig_comentario_1" }));

    const result = await publishToInstagram({
      credentials,
      caption: "Texto",
      imageUrl: "https://patriacr.com/imagen.jpg",
      linkUrl: "https://patriacr.com/noticia/ejemplo",
    });

    expect(result).toEqual({
      postId: "ig_post_1",
      commentId: "ig_comentario_1",
      commentPosted: true,
    });
    expect(calledPaths()).toEqual([
      "17841400000000000/media",
      "17841400000000000/media_publish",
      "ig_post_1/comments",
    ]);
  });

  it("pasa el contenedor recién creado al paso de publicación", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ id: "contenedor-abc" }))
      .mockResolvedValueOnce(ok({ id: "ig_post_2" }));

    await publishToInstagram({
      credentials,
      caption: "Texto",
      imageUrl: "https://patriacr.com/imagen.jpg",
    });

    const publishBody = fetchMock.mock.calls[1][1].body as URLSearchParams;
    expect(publishBody.get("creation_id")).toBe("contenedor-abc");
  });

  it("no intenta nada cuando Instagram no está vinculado", async () => {
    await expect(
      publishToInstagram({
        credentials: { ...credentials, igId: "" },
        caption: "Texto",
        imageUrl: "https://patriacr.com/imagen.jpg",
      })
    ).rejects.toThrow(/META_IG_ID/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explica el tope de 24 horas de Meta cuando rechaza el contenedor", async () => {
    fetchMock.mockResolvedValueOnce(
      fail({ error: { message: "Application request limit reached", code: 9 } })
    );

    await expect(
      publishToInstagram({
        credentials,
        caption: "Texto",
        imageUrl: "https://patriacr.com/imagen.jpg",
      })
    ).rejects.toThrow(/24 horas/);
  });

  it("avisa cuando el paso de publicación no devuelve identificador", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ id: "contenedor2" }))
      .mockResolvedValueOnce(ok({}));

    await expect(
      publishToInstagram({
        credentials,
        caption: "Texto",
        imageUrl: "https://patriacr.com/imagen.jpg",
      })
    ).rejects.toThrow(/identificador/i);
  });

  it("reporta el post como hecho aunque falle el comentario", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ id: "contenedor3" }))
      .mockResolvedValueOnce(ok({ id: "ig_post_3" }))
      .mockResolvedValueOnce(fail({ error: { message: "boom", code: 1 } }, 500));

    const result = await publishToInstagram({
      credentials,
      caption: "Texto",
      imageUrl: "https://patriacr.com/imagen.jpg",
      linkUrl: "https://patriacr.com/noticia/ejemplo",
    });

    expect(result.postId).toBe("ig_post_3");
    expect(result.commentPosted).toBe(false);
    expect(result.commentError).toContain("transitorio");
  });
});
