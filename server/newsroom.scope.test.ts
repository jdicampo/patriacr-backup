import { describe, expect, it } from "vitest";
import { SECTIONS, SECTION_KEYS, type SectionKey } from "../shared/sections";

const COSTA_RICA_SECTIONS: SectionKey[] = [
  "sucesos",
  "nacionales",
  "deportes",
  "politica",
  "entretenimiento",
];
const GLOBAL_SECTIONS: SectionKey[] = [
  "internacionales",
  "tecnologia",
  "negocios",
];

describe("newsroom geographic scope", () => {
  it("keeps the five local sections focused on Costa Rica", () => {
    for (const section of COSTA_RICA_SECTIONS) {
      expect(SECTIONS[section].scope).toBe("costa-rica");
    }
  });

  it("keeps Internacionales, Tecnologia and Negocios global", () => {
    for (const section of GLOBAL_SECTIONS) {
      expect(SECTIONS[section].scope).toBe("global");
    }
  });

  it("assigns a scope to every section with no section left out", () => {
    expect(SECTION_KEYS).toHaveLength(8);
    const covered = [...COSTA_RICA_SECTIONS, ...GLOBAL_SECTIONS].sort();
    expect([...SECTION_KEYS].sort()).toEqual(covered);
    for (const section of SECTION_KEYS) {
      expect(["costa-rica", "global"]).toContain(SECTIONS[section].scope);
    }
  });
});
