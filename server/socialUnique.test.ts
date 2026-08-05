/**
 * Covers the duplicate-post protection that now lives in the database.
 *
 * Every repeat post the Page received traced back to trusting the ledger. The last
 * one went out because a cleanup deleted a `failed` row that did correspond to a
 * real post, freeing the story to be published again — with a freshly written
 * caption, so comparing text would not have caught it either. The unique
 * constraint removes that whole class of failure, and these tests pin the code
 * path that turns its rejection into a clean skip instead of a retry.
 */
import { describe, expect, it } from "vitest";

import { AlreadyClaimedError, isDuplicateKeyError } from "./socialDb";

describe("proteccion de unicidad por nota y red", () => {
  it("reconoce el rechazo por clave duplicada segun el codigo del driver", () => {
    expect(isDuplicateKeyError({ code: "ER_DUP_ENTRY" })).toBe(true);
    expect(isDuplicateKeyError({ errno: 1062 })).toBe(true);
  });

  it("tambien lo reconoce por el mensaje, que es lo que llega envuelto", () => {
    // Drizzle wraps driver errors, so the code is often only in the text.
    const wrapped = new Error(
      "Failed query: insert into `socialPosts` ... Duplicate entry '3570002-facebook' for key 'social_posts_article_network_unique'"
    );
    expect(isDuplicateKeyError(wrapped)).toBe(true);
  });

  it("no confunde otros errores con un duplicado", () => {
    expect(isDuplicateKeyError(new Error("connection lost"))).toBe(false);
    expect(isDuplicateKeyError({ code: "ER_NO_SUCH_TABLE" })).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
    expect(isDuplicateKeyError(undefined)).toBe(false);
  });

  it("el error tipado dice que nota y que red, para que el panel lo explique", () => {
    const error = new AlreadyClaimedError(3570002, "facebook");
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("AlreadyClaimedError");
    expect(error.message).toContain("3570002");
    expect(error.message).toContain("facebook");
  });

  it("es distinguible de un fallo cualquiera con instanceof", () => {
    // The publish path branches on this: skip quietly vs. surface a failure.
    const duplicate: unknown = new AlreadyClaimedError(1, "facebook");
    const other: unknown = new Error("Meta respondio 500");
    expect(duplicate instanceof AlreadyClaimedError).toBe(true);
    expect(other instanceof AlreadyClaimedError).toBe(false);
  });
});
