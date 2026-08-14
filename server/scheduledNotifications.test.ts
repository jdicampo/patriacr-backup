import { describe, expect, it } from "vitest";
import { newsroomNotificationPayload } from "./scheduled";

describe("newsroomNotificationPayload", () => {
  it("resume una ronda automática creada sin incluir enlaces ni notificar contenido manual", () => {
    expect(
      newsroomNotificationPayload({
        slot: "morning",
        created: 2,
        published: 0,
        held: 2,
        sections: ["tecnologia", "negocios"],
      })
    ).toEqual({
      title: "PatriaCR | 2 notas nuevas",
      content:
        "La edición de mañana creó 2 notas. Publicadas: 0; pendientes: 2. Secciones: tecnologia, negocios.",
    });
  });

  it("usa singular cuando una ronda crea solo una nota", () => {
    expect(
      newsroomNotificationPayload({
        slot: "executive",
        created: 1,
        published: 1,
        held: 0,
        sections: ["politica"],
      }).title
    ).toBe("PatriaCR | 1 nota nueva");
  });
});
