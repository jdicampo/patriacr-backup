/**
 * The section rotation that replaced "highest rating wins".
 *
 * Context: on 5 August the Page published four stories in a whole day while a
 * hundred were available, because the pick was `ORDER BY rating DESC` and dozens
 * of stories tie at rating 5 — the same one came up every tick.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const claimed = vi.hoisted(() => ({ ids: new Set<number>() }));
const recent = vi.hoisted(() => ({ sections: [] as string[] }));
const pool = vi.hoisted(() => ({ rows: [] as unknown[] }));

vi.mock("./socialDb", () => ({
  getClaimedArticleIds: async () => claimed.ids,
  getRecentPostedSections: async () => recent.sections,
  listDailyCandidates: async () => pool.rows,
  listBacklogCandidates: async () => pool.rows,
  claimSocialPost: async () => 1,
  updateSocialPost: async () => undefined,
  findSocialPostById: async () => null,
  countPostedInPhase: async () => 0,
  countPostedSince: async () => 0,
  getLastPostedAt: async () => null,
  findPublishableArticleByNumber: async () => null,
  getPublishableArticle: async () => null,
  listManualCandidates: async () => [],
  reapStalePending: async () => 0,
  listSocialPosts: async () => [],
  getSocialStats: async () => ({}),
}));

vi.mock("./newsroomDb", () => ({ getConfigMap: async () => new Map() }));

const { pickNextArticle } = await import("./socialQueue");

type Row = {
  id: number;
  section: string;
  rating: number;
  publishedAt: Date;
  title: string;
  slug: string;
  description: string;
  imageUrl: string;
};

const story = (
  id: number,
  section: string,
  rating: number,
  daysAgo = 0
): Row => ({
  id,
  section,
  rating,
  publishedAt: new Date(Date.now() - daysAgo * 86400000),
  title: `Nota ${id}`,
  slug: `nota-${id}`,
  description: "bajada",
  imageUrl: "/manus-storage/x.png",
});

const settings = { minRating: 4 } as never;

beforeEach(() => {
  claimed.ids = new Set();
  recent.sections = [];
  pool.rows = [];
});

describe("reparto entre secciones", () => {
  it("prefiere una seccion que no ha salido, aunque tenga menor calificacion", async () => {
    pool.rows = [story(1, "politica", 5), story(2, "deportes", 4)];
    recent.sections = ["politica", "politica", "politica"];

    const picked = await pickNextArticle({
      network: "facebook",
      phase: "daily",
      settings,
    });
    expect(picked?.section).toBe("deportes");
  });

  it("dentro de la misma seccion manda la calificacion", async () => {
    pool.rows = [story(1, "deportes", 4), story(2, "deportes", 5)];
    const picked = await pickNextArticle({
      network: "facebook",
      phase: "daily",
      settings,
    });
    expect(picked?.id).toBe(2);
  });

  it("con igual calificacion y seccion gana la mas reciente", async () => {
    pool.rows = [story(1, "deportes", 5, 3), story(2, "deportes", 5, 0)];
    const picked = await pickNextArticle({
      network: "facebook",
      phase: "daily",
      settings,
    });
    expect(picked?.id).toBe(2);
  });

  it("rota: la seccion que salio hace mas tiempo va antes que la reciente", async () => {
    pool.rows = [story(1, "politica", 5), story(2, "sucesos", 5)];
    // sucesos salio hace 3 posts, politica hace 1 → toca sucesos.
    recent.sections = ["politica", "deportes", "sucesos"];
    const picked = await pickNextArticle({
      network: "facebook",
      phase: "daily",
      settings,
    });
    expect(picked?.section).toBe("sucesos");
  });

  it("nunca devuelve una nota ya reclamada", async () => {
    pool.rows = [story(1, "politica", 5), story(2, "deportes", 4)];
    claimed.ids = new Set([1]);
    const picked = await pickNextArticle({
      network: "facebook",
      phase: "daily",
      settings,
    });
    expect(picked?.id).toBe(2);
  });

  it("devuelve null cuando todo esta reclamado", async () => {
    pool.rows = [story(1, "politica", 5)];
    claimed.ids = new Set([1]);
    const picked = await pickNextArticle({
      network: "facebook",
      phase: "daily",
      settings,
    });
    expect(picked).toBeNull();
  });

  it("recorre las ocho secciones sin repetir mientras haya material", async () => {
    const sections = [
      "politica",
      "nacionales",
      "sucesos",
      "deportes",
      "tecnologia",
      "internacionales",
      "negocios",
      "entretenimiento",
    ];
    // Two stories per section, all tied at rating 5 — the exact shape that used to
    // make the scheduler loop on one story.
    pool.rows = sections.flatMap((section, index) => [
      story(index * 2 + 1, section, 5),
      story(index * 2 + 2, section, 5),
    ]);

    const chosen: string[] = [];
    for (let round = 0; round < 8; round += 1) {
      const picked = await pickNextArticle({
        network: "facebook",
        phase: "daily",
        settings,
      });
      if (!picked) break;
      chosen.push(picked.section);
      claimed.ids.add(picked.id);
      // Simulate the ledger: newest first, same window as SECTION_MEMORY.
      recent.sections = [picked.section, ...recent.sections].slice(0, 9);
    }

    expect(chosen).toHaveLength(8);
    expect(new Set(chosen).size).toBe(8);
  });
});
