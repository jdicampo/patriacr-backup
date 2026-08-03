import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { listArticlesForAdmin } from "./newsroomDb";

/**
 * Search is exercised through the public tRPC caller so the whole path is
 * covered: input validation, the ranking query and the section counters.
 */
const caller = appRouter.createCaller({
  user: null,
  req: {} as never,
  res: {} as never,
});

describe("public search", () => {
  it("returns nothing and flags the reason for empty or 1-char queries", async () => {
    const empty = await caller.site.search({ query: "" });
    expect(empty.items).toEqual([]);
    expect(empty.total).toBe(0);
    expect(empty.why).toBe("too-short");

    const single = await caller.site.search({ query: "a" });
    expect(single.items).toEqual([]);
    expect(single.why).toBe("too-short");
  });

  it("trims the query before deciding it is too short", async () => {
    const padded = await caller.site.search({ query: "   " });
    expect(padded.why).toBe("too-short");
    expect(padded.query).toBe("");
  });

  it("finds published stories by a word in the headline", async () => {
    const result = await caller.site.search({ query: "Costa" });
    expect(result.why).toBe("ok");
    expect(result.total).toBeGreaterThan(0);
    // Every hit must actually contain the term somewhere searchable.
    for (const item of result.items) {
      const haystack = `${item.title} ${item.description} ${item.body}`.toLowerCase();
      expect(haystack).toContain("costa");
    }
  });

  it("ranks headline matches above body-only matches", async () => {
    const result = await caller.site.search({ query: "Costa", pageSize: 40 });
    if (result.items.length < 2) return;
    const score = (item: (typeof result.items)[number]) => {
      const term = "costa";
      if (item.title.toLowerCase().includes(term)) return 3;
      if (item.description.toLowerCase().includes(term)) return 2;
      return 1;
    };
    const scores = result.items.map(score);
    const sorted = [...scores].sort((a, b) => b - a);
    expect(scores).toEqual(sorted);
  });

  it("narrows results to a single section when asked", async () => {
    const all = await caller.site.search({ query: "Costa", pageSize: 40 });
    if (all.total === 0) return;
    const section = all.items[0]!.section;
    const scoped = await caller.site.search({
      query: "Costa",
      section,
      pageSize: 40,
    });
    expect(scoped.items.length).toBeGreaterThan(0);
    for (const item of scoped.items) expect(item.section).toBe(section);
    expect(scoped.total).toBeLessThanOrEqual(all.total);
  });

  it("reports per-section counts that add up to the unfiltered total", async () => {
    const result = await caller.site.search({ query: "Costa", pageSize: 40 });
    if (result.total === 0) return;
    const sum = Object.values(result.countsBySection).reduce(
      (acc, n) => acc + n,
      0
    );
    expect(sum).toBe(result.total);
  });

  it("paginates without repeating rows across pages", async () => {
    const first = await caller.site.search({ query: "e", pageSize: 6 });
    // "e" is one char, so this must be rejected rather than dumping the archive.
    expect(first.why).toBe("too-short");

    const page1 = await caller.site.search({ query: "de", page: 1, pageSize: 6 });
    if (page1.total <= 6) return;
    const page2 = await caller.site.search({ query: "de", page: 2, pageSize: 6 });
    const ids1 = page1.items.map(item => item.id);
    const ids2 = page2.items.map(item => item.id);
    expect(ids1.some(id => ids2.includes(id))).toBe(false);
  });

  it("never leaks unpublished drafts or the internal rating", async () => {
    const result = await caller.site.search({ query: "de", pageSize: 40 });
    for (const item of result.items) {
      expect(item).not.toHaveProperty("rating");
      expect(item).not.toHaveProperty("status");
    }
  });

  it("excludes pending and rejected stories from the results", async () => {
    // Pull the real non-published rows straight from the DB, then assert that
    // none of their slugs can ever surface through the public search.
    const pending = await listArticlesForAdmin({ status: "pending", limit: 40 });
    const rejected = await listArticlesForAdmin({
      status: "rejected",
      limit: 40,
    });
    const hidden = [...pending.items, ...rejected.items];
    if (hidden.length === 0) return;

    const hiddenSlugs = new Set(hidden.map(row => row.slug));
    // Search using a word taken from each hidden headline: if the filter were
    // missing, these are exactly the rows that would leak.
    for (const row of hidden.slice(0, 5)) {
      const word =
        row.title
          .split(/\s+/)
          .find(chunk => chunk.replace(/[^\p{L}]/gu, "").length >= 5) ?? "";
      const term = word.replace(/[^\p{L}]/gu, "");
      if (term.length < 2) continue;
      const result = await caller.site.search({ query: term, pageSize: 40 });
      for (const item of result.items) {
        expect(hiddenSlugs.has(item.slug)).toBe(false);
      }
    }
  });

  it("keeps the section counters limited to published stories too", async () => {
    const pending = await listArticlesForAdmin({ status: "pending", limit: 40 });
    if (pending.items.length === 0) return;
    const row = pending.items[0]!;
    const word =
      row.title
        .split(/\s+/)
        .find(chunk => chunk.replace(/[^\p{L}]/gu, "").length >= 5) ?? "";
    const term = word.replace(/[^\p{L}]/gu, "");
    if (term.length < 2) return;

    const result = await caller.site.search({ query: term, pageSize: 40 });
    // Counters must agree with the (published-only) total, so a hidden draft
    // cannot inflate a section chip.
    const sum = Object.values(result.countsBySection).reduce(
      (acc, n) => acc + n,
      0
    );
    expect(sum).toBe(result.total);
  });

  it("returns an empty list for a term nobody wrote about", async () => {
    const result = await caller.site.search({
      query: "zzqqxxnoexistetermino",
    });
    expect(result.why).toBe("ok");
    expect(result.total).toBe(0);
    expect(result.items).toEqual([]);
  });
});
