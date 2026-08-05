/**
 * Regression tests for the manual publish field in the social panel.
 *
 * The field used to demand the internal database id, which an editor never
 * sees: TiDB hands out ids in per-node blocks (1, 30001, 60001...), so the note
 * shown as #190 is really id 2850002. Typing 190 simply reported "la nota no
 * existe". The lookup now resolves the consecutive number first.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getDb = vi.fn();
vi.mock("./db", () => ({ getDb: () => getDb() }));

import { findPublishableArticleByNumber, listManualCandidates } from "./socialDb";
import { articles } from "../drizzle/schema";

/**
 * Minimal stand-in for the Drizzle builder. Rather than parsing the SQL
 * expression, it counts the selects: the queries run in a known order, so the
 * call number identifies which one is being answered. Every chain step is also
 * awaitable because some helpers await the builder without calling `limit`.
 */
function fakeDb(handler: (call: number) => unknown[]) {
  let call = 0;
  const orderByArgs: unknown[][] = [];
  const whereArgs: unknown[][] = [];
  const builder = () => {
    const current = ++call;
    const rows = () => Promise.resolve(handler(current));
    const chain: Record<string, unknown> = {
      then: (...args: unknown[]) =>
        (rows() as unknown as { then: (...a: unknown[]) => unknown }).then(
          ...(args as [])
        ),
    };
    chain.where = (...args: unknown[]) => {
      whereArgs.push(args);
      return chain;
    };
    chain.orderBy = (...args: unknown[]) => {
      orderByArgs.push(args);
      return chain;
    };
    chain.groupBy = () => chain;
    chain.offset = () => chain;
    chain.limit = () => rows();
    return chain;
  };
  return {
    select: () => ({ from: () => builder() }),
    orderByArgs,
    whereArgs,
  };
}

beforeEach(() => {
  getDb.mockReset();
});

describe("findPublishableArticleByNumber", () => {
  it("finds the note by the consecutive number the editor sees (#190)", async () => {
    getDb.mockResolvedValue(
      fakeDb(call =>
        call === 1 ? [{ id: 2850002, numeroNota: 190, title: "Nota" }] : []
      )
    );
    const found = await findPublishableArticleByNumber(190);
    expect(found?.id).toBe(2850002);
    expect(found?.numeroNota).toBe(190);
  });

  it("falls back to the internal id so old habits keep working", async () => {
    getDb.mockResolvedValue(
      fakeDb(call =>
        call === 1 ? [] : [{ id: 2850002, numeroNota: 190, title: "Nota" }]
      )
    );
    const found = await findPublishableArticleByNumber(2850002);
    expect(found?.id).toBe(2850002);
  });

  it("returns null when neither the number nor the id exist", async () => {
    getDb.mockResolvedValue(fakeDb(() => []));
    expect(await findPublishableArticleByNumber(999999)).toBeNull();
  });

  it("returns null instead of throwing when the database is unavailable", async () => {
    getDb.mockResolvedValue(null);
    expect(await findPublishableArticleByNumber(190)).toBeNull();
  });

  it("keeps the consecutive number as a real column of the table", () => {
    // Guards against dropping `numeroNota` from the projection again, which is
    // what left the panel unable to show any number at all.
    expect(articles.numeroNota).toBeDefined();
  });
});

describe("listManualCandidates", () => {
  it("offers only the notes not yet claimed on that network", async () => {
    // Call 1 is the ledger lookup (article 1 already went out); call 2 is the
    // article list.
    getDb.mockResolvedValue(
      fakeDb(call =>
        call === 1
          ? [{ articleId: 1 }]
          : [
              { id: 1, numeroNota: 190, title: "Ya publicada" },
              { id: 2, numeroNota: 189, title: "Pendiente" },
            ]
      )
    );
    const list = await listManualCandidates({ network: "facebook", limit: 5 });
    expect(list.map(item => item.numeroNota)).toEqual([189]);
  });

  it("returns an empty list when the database is unavailable", async () => {
    getDb.mockResolvedValue(null);
    expect(
      await listManualCandidates({ network: "facebook", limit: 5 })
    ).toEqual([]);
  });

  /**
   * The bug behind "no me funciona el 184": the list was ordered by editorial
   * rating, so a rating-4 story published minutes ago sat in position 35 behind
   * 34 older five-star ones and fell outside the rows the panel showed. An
   * editor reaching for the manual button wants the newest story, so recency
   * decides the order now.
   */
  it("orders by publication date, never by rating", async () => {
    const db = fakeDb(() => []);
    getDb.mockResolvedValue(db);
    await listManualCandidates({ network: "facebook", limit: 5 });
    expect(db.orderByArgs).toHaveLength(1);
    // Drizzle order terms are circular objects, so read the column names the
    // expression touches instead of serialising it.
    const columns = new Set<string>();
    const walk = (node: unknown, depth: number) => {
      if (!node || depth > 6) return;
      if (Array.isArray(node)) {
        node.forEach(item => walk(item, depth + 1));
        return;
      }
      if (typeof node !== "object") return;
      const record = node as Record<string, unknown>;
      if (typeof record.name === "string" && "table" in record) {
        columns.add(record.name);
        return;
      }
      Object.entries(record)
        .filter(([key]) => key !== "table")
        .forEach(([, value]) => walk(value, depth + 1));
    };
    walk(db.orderByArgs[0], 0);
    expect([...columns]).toContain("publishedAt");
    expect([...columns]).not.toContain("rating");
  });

  it("keeps the database order instead of re-sorting by rating", async () => {
    getDb.mockResolvedValue(
      fakeDb(call =>
        call === 1
          ? []
          : [
              { id: 3, numeroNota: 186, rating: 2, title: "Recien salida" },
              { id: 2, numeroNota: 184, rating: 4, title: "Open Secure AI" },
              { id: 1, numeroNota: 150, rating: 5, title: "Vieja con cinco" },
            ]
      )
    );
    const list = await listManualCandidates({ network: "facebook", limit: 5 });
    expect(list.map(item => item.numeroNota)).toEqual([186, 184, 150]);
  });

  it("narrows the list by consecutive number so any note stays reachable", async () => {
    const db = fakeDb(call =>
      call === 1 ? [] : [{ id: 2, numeroNota: 184, title: "Open Secure AI" }]
    );
    getDb.mockResolvedValue(db);
    const list = await listManualCandidates({
      network: "facebook",
      limit: 5,
      search: "184",
    });
    expect(list.map(item => item.numeroNota)).toEqual([184]);
    expect(db.whereArgs.length).toBeGreaterThan(0);
  });

  it("narrows the list by words from the headline", async () => {
    getDb.mockResolvedValue(
      fakeDb(call =>
        call === 1 ? [] : [{ id: 2, numeroNota: 184, title: "Open Secure AI" }]
      )
    );
    const list = await listManualCandidates({
      network: "facebook",
      limit: 5,
      search: "Open Secure",
    });
    expect(list.map(item => item.numeroNota)).toEqual([184]);
  });

  it("ignores a blank search term instead of filtering everything out", async () => {
    getDb.mockResolvedValue(
      fakeDb(call =>
        call === 1 ? [] : [{ id: 2, numeroNota: 184, title: "Nota" }]
      )
    );
    const list = await listManualCandidates({
      network: "facebook",
      limit: 5,
      search: "   ",
    });
    expect(list).toHaveLength(1);
  });
});
