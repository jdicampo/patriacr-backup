import { describe, expect, it } from "vitest";
import {
  ALIGNED_GOVERNMENTS,
  PRIORITY_BLOC,
  SCRUTINISED_ACTORS,
  SELECTION_RULES,
  TRUTH_RULES,
  buildEditorialGuidelines,
  SECTION_EDITORIAL_NOTES,
} from "../shared/editorialLine";

describe("editorial line", () => {
  it("names the three governments the newsroom does not attack", () => {
    const joined = ALIGNED_GOVERNMENTS.join(" ").toLowerCase();
    expect(joined).toContain("costa rica");
    expect(joined).toContain("estados unidos");
    expect(joined).toContain("salvador");
  });

  it("lists the scrutinised left-wing actors the owner asked for", () => {
    const joined = SCRUTINISED_ACTORS.join(" ").toLowerCase();
    for (const name of ["villalta", "robles", "dobles", "frente amplio"]) {
      expect(joined).toContain(name);
    }
  });

  it("gives Pueblo Soberano front-page priority", () => {
    expect(PRIORITY_BLOC.toLowerCase()).toContain("pueblo soberano");
  });

  it("keeps both selection rules and hard truth limits", () => {
    expect(SELECTION_RULES.length).toBeGreaterThan(0);
    expect(TRUTH_RULES.length).toBeGreaterThan(0);
  });

  it("states the truth limits last so the model reads them as final word", () => {
    const text = buildEditorialGuidelines();
    const firstSelection = text.indexOf(SELECTION_RULES[0]);
    const firstTruth = text.indexOf(TRUTH_RULES[0]);
    expect(firstSelection).toBeGreaterThanOrEqual(0);
    expect(firstTruth).toBeGreaterThan(firstSelection);
  });

  it("forbids fabrication even when it would favour the line", () => {
    const truth = TRUTH_RULES.join(" ").toLowerCase();
    expect(truth).toMatch(/invent|fabric|falsa/);
    expect(truth).toMatch(/verificab|cita/);
  });

  it("carries a dedicated note for the politics desk", () => {
    expect(SECTION_EDITORIAL_NOTES.politica).toBeTruthy();
    expect(SECTION_EDITORIAL_NOTES.politica.length).toBeGreaterThan(40);
  });
});
