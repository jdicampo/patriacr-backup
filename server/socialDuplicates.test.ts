/**
 * Regression suite for the duplicate-posting incident of 5 August 2026.
 *
 * The Page received the same three stories every ten minutes for three hours. The
 * cause was a sequencing bug, not a Meta problem: the post was created, the
 * process died before the row was updated, the reaper released the story, and the
 * scheduler published it again. These tests pin each link of that chain.
 */
import { describe, expect, it, vi } from "vitest";

import { publishToFacebook, publishToInstagram } from "./socialMeta";

const credentials = { pageId: "111", pageToken: "tok", igId: "222" };

const photo = {
  bytes: Buffer.from("jpeg"),
  contentType: "image/jpeg",
  filename: "nota.jpg",
};

/** Minimal Graph API stub: one reply per call, in order. */
const stubGraph = (replies: Array<{ ok: boolean; body: unknown }>) => {
  let call = 0;
  return vi.fn(async () => {
    const reply = replies[Math.min(call, replies.length - 1)];
    call += 1;
    return {
      ok: reply.ok,
      status: reply.ok ? 200 : 400,
      text: async () => JSON.stringify(reply.body),
    } as unknown as Response;
  });
};

describe("registro del post antes del comentario", () => {
  it("avisa del post en cuanto Meta lo confirma, antes de comentar", async () => {
    const order: string[] = [];
    global.fetch = stubGraph([
      { ok: true, body: { post_id: "111_999" } },
      { ok: true, body: { id: "comment-1" } },
    ]) as unknown as typeof fetch;

    const outcome = await publishToFacebook({
      credentials,
      caption: "titular",
      photo,
      linkUrl: "https://patriacr.com/noticia/x",
      onPostCreated: async postId => {
        order.push(`registrado:${postId}`);
      },
    });

    expect(order).toEqual(["registrado:111_999"]);
    expect(outcome.postId).toBe("111_999");
    expect(outcome.commentPosted).toBe(true);
  });

  it("registra el post aunque el comentario falle despues", async () => {
    global.fetch = stubGraph([
      { ok: true, body: { post_id: "111_777" } },
      { ok: false, body: { error: { message: "sin permiso", code: 200 } } },
    ]) as unknown as typeof fetch;

    const registered: string[] = [];
    const outcome = await publishToFacebook({
      credentials,
      caption: "titular",
      photo,
      linkUrl: "https://patriacr.com/noticia/x",
      onPostCreated: async postId => {
        registered.push(postId);
      },
    });

    expect(registered).toEqual(["111_777"]);
    expect(outcome.postId).toBe("111_777");
    expect(outcome.commentPosted).toBe(false);
    expect(outcome.commentError).toContain("sin permiso");
  });

  it("no deja que un fallo al registrar tumbe la publicacion", async () => {
    global.fetch = stubGraph([
      { ok: true, body: { post_id: "111_555" } },
      { ok: true, body: { id: "comment-2" } },
    ]) as unknown as typeof fetch;

    const outcome = await publishToFacebook({
      credentials,
      caption: "titular",
      photo,
      linkUrl: "https://patriacr.com/noticia/x",
      onPostCreated: async () => {
        throw new Error("base de datos caida");
      },
    });

    // The post exists on the Page, so the operation must still report success.
    expect(outcome.postId).toBe("111_555");
    expect(outcome.commentPosted).toBe(true);
  });

  it("no llama al registro cuando Meta rechaza la publicacion", async () => {
    global.fetch = stubGraph([
      { ok: false, body: { error: { message: "token vencido", code: 190 } } },
    ]) as unknown as typeof fetch;

    const onPostCreated = vi.fn();
    await expect(
      publishToFacebook({
        credentials,
        caption: "titular",
        photo,
        linkUrl: "https://patriacr.com/noticia/x",
        onPostCreated,
      })
    ).rejects.toThrow(/token vencido/);
    expect(onPostCreated).not.toHaveBeenCalled();
  });

  it("aplica el mismo contrato en Instagram", async () => {
    global.fetch = stubGraph([
      { ok: true, body: { id: "container-1" } },
      { ok: true, body: { id: "ig-post-1" } },
      { ok: true, body: { id: "ig-comment-1" } },
    ]) as unknown as typeof fetch;

    const registered: string[] = [];
    const outcome = await publishToInstagram({
      credentials,
      caption: "titular",
      imageUrl: "https://cdn.example/x.jpg",
      linkUrl: "https://patriacr.com/noticia/x",
      onPostCreated: async postId => {
        registered.push(postId);
      },
    });

    expect(registered).toEqual(["ig-post-1"]);
    expect(outcome.postId).toBe("ig-post-1");
  });
});
