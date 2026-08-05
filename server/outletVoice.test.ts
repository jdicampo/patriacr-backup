/**
 * The reader asked why a treasury story mentioned "UNIVERSIDAD". It was the
 * source outlet (Semanario Universidad) talking about itself, copied verbatim.
 */
import { describe, expect, it } from "vitest";
import { selfNamesFor, stripOutletVoice } from "./outletVoice";

describe("stripOutletVoice", () => {
  it("reescribe el caso real de la nota 217", () => {
    const body =
      "Asi quedo evidenciado en una serie de oficios, correos electronicos entre " +
      "funcionarios y una grabacion a la que UNIVERSIDAD tuvo acceso.";
    const clean = stripOutletVoice(body, "semanariouniversidad.com");
    expect(clean).not.toContain("UNIVERSIDAD");
    expect(clean).toContain("tuvo acceso el medio");
    // The fact survives; only the attribution changed.
    expect(clean).toContain("grabacion");
  });

  it("reescribe la autorreferencia que abre la frase", () => {
    const body =
      "Fin del parrafo anterior. UNIVERSIDAD tambien pregunto al funcionario por " +
      "que se actuo de esa manera.";
    const clean = stripOutletVoice(body, "semanariouniversidad.com");
    expect(clean).not.toContain("UNIVERSIDAD");
    expect(clean).toContain("El medio que reveló el caso tambien pregunto");
  });

  it("reescribe la mencion de CRHoy en sus propias notas", () => {
    const clean = stripOutletVoice(
      "El documento fue confirmado a CRHoy por la fiscalia.",
      "crhoy.com"
    );
    expect(clean).not.toContain("CRHoy");
    // "confirmado a CRHoy" -> "confirmado al medio que reveló el caso".
    expect(clean).toContain("al medio que reveló el caso");
  });

  it("usa la tilde correcta en el texto insertado", () => {
    const clean = stripOutletVoice(
      "Una grabacion a la que UNIVERSIDAD tuvo acceso.",
      "semanariouniversidad.com"
    );
    expect(clean).toContain("reveló");
    expect(clean).not.toContain("revelo el caso");
  });

  it("contrae 'a el' en 'al' tras la sustitucion", () => {
    // Real defect found in note 197: "según confirmó a el medio que reveló…".
    const clean = stripOutletVoice(
      "Segun informo a La Nación el Ministerio de Seguridad, hubo dos heridos.",
      "nacion.com"
    );
    expect(clean).not.toMatch(/\ba el medio\b/);
  });

  it("elimina la mencion cuando el sujeto ya es la fuente oficial", () => {
    const clean = stripOutletVoice(
      "Un choque, segun confirmo a La Nación el Ministerio de Seguridad Publica.",
      "nacion.com"
    );
    expect(clean).not.toContain("La Nación");
    expect(clean).not.toContain("medio que reveló");
    expect(clean).toContain("segun confirmo el Ministerio de Seguridad Publica");
  });

  it("reescribe La Nacion con y sin acento", () => {
    expect(
      stripOutletVoice("Segun consulto La Nación, el plazo vence.", "nacion.com")
    ).not.toContain("La Nación");
    expect(
      stripOutletVoice("Segun consulto La Nacion, el plazo vence.", "nacion.com")
    ).not.toContain("La Nacion");
  });

  it("reescribe Diario Extra y Delfino", () => {
    expect(
      stripOutletVoice("Diario Extra publico la lista.", "diarioextra.com")
    ).not.toContain("Diario Extra");
    expect(
      stripOutletVoice("Delfino consulto a la Sala.", "delfino.cr")
    ).not.toContain("Delfino");
  });

  it("no toca el sustantivo comun en minuscula", () => {
    const body = "La universidad estatal presento su presupuesto.";
    expect(stripOutletVoice(body, "semanariouniversidad.com")).toBe(body);
  });

  it("no altera el cuerpo cuando la fuente es otra", () => {
    const body = "El informe menciona a la UNIVERSIDAD de Costa Rica.";
    // Source is crhoy: "UNIVERSIDAD" here is a real institution, not a byline.
    expect(stripOutletVoice(body, "crhoy.com")).toBe(body);
  });

  it("devuelve el cuerpo intacto sin fuente conocida ni texto", () => {
    expect(stripOutletVoice("Texto cualquiera.", null)).toBe("Texto cualquiera.");
    expect(stripOutletVoice("", "crhoy.com")).toBe("");
  });

  it("no deja espacios dobles tras la sustitucion", () => {
    const clean = stripOutletVoice(
      "Una grabacion a la que UNIVERSIDAD tuvo acceso.",
      "semanariouniversidad.com"
    );
    expect(clean).not.toMatch(/ {2}/);
    expect(clean).not.toMatch(/ \./);
  });
});

describe("selfNamesFor", () => {
  it("conoce la firma del semanario", () => {
    expect(selfNamesFor("semanariouniversidad.com")).toContain("UNIVERSIDAD");
  });

  it("deriva el nombre de un medio no catalogado a partir del dominio", () => {
    expect(selfNamesFor("nuevomedio.cr")).toContain("nuevomedio");
  });

  it("no inventa nombres para dominios muy cortos", () => {
    expect(selfNamesFor("ab.cr")).toHaveLength(0);
  });

  it("devuelve vacio sin fuente", () => {
    expect(selfNamesFor(null)).toHaveLength(0);
  });
});
