import { describe, expect, it } from "vitest";
import {
  buildJargonSystem,
  buildRewriteSystem,
  buildReviewUser,
  filterCommonWords,
  hasDanglingApposition,
  headlineHasDefinition,
  keepsFigures,
  MIN_LENGTH_RATIO,
  numbersIn,
  unwedgeAppositions,
} from "./readability";

describe("numbersIn", () => {
  it("normaliza separadores de miles y decimales", () => {
    expect(numbersIn("1.250 litros y 3,5 kilos")).toEqual(["1250", "35"]);
  });

  it("ignora el punto final de la oracion", () => {
    expect(numbersIn("Fueron 22.")).toEqual(["22"]);
  });

  it("devuelve lista vacia sin cifras", () => {
    expect(numbersIn("Sin numeros aqui")).toEqual([]);
  });
});

describe("keepsFigures", () => {
  it("acepta la reescritura que conserva todas las cifras", () => {
    const original = "Decomisaron 1.250 litros en seis estanones.";
    const rewritten =
      "Decomisaron 1.250 litros, es decir, mas de mil litros, en seis estanones.";
    expect(keepsFigures(original, rewritten)).toBe(true);
  });

  it("rechaza la reescritura que cambia una cifra", () => {
    expect(keepsFigures("Fueron 1.250 litros.", "Fueron 1.200 litros.")).toBe(
      false
    );
  });

  it("rechaza la reescritura que pierde una cifra", () => {
    expect(keepsFigures("Fueron 1.250 litros en 6 estanones.", "Fueron 1.250 litros.")).toBe(
      false
    );
  });

  it("permite cifras nuevas aportadas por una explicacion", () => {
    expect(
      keepsFigures("La ley cambio.", "La ley 9635, vigente desde 2018, cambio.")
    ).toBe(true);
  });
});

describe("headlineHasDefinition", () => {
  const original =
    "Fiscalia pide sobreseimiento para hija de 'Macho Coca' detenida por presunto robo";

  it("detecta la definicion intercalada que se colo en la primera prueba", () => {
    const bad =
      "Fiscalia pide sobreseimiento, es decir, el cierre del caso sin llegar a juicio, para hija de 'Macho Coca'";
    expect(headlineHasDefinition(bad, original)).toBe(true);
  });

  it("detecta 'o sea' como definicion", () => {
    expect(headlineHasDefinition("Pide sobreseimiento, o sea el archivo", "Pide sobreseimiento")).toBe(
      true
    );
  });

  it("acepta un titular reformulado sin definiciones", () => {
    const good =
      "Fiscalia pide cerrar el caso contra hija de 'Macho Coca' detenida por presunto robo";
    expect(headlineHasDefinition(good, original)).toBe(false);
  });

  it("rechaza un titular que se alarga demasiado", () => {
    expect(headlineHasDefinition(`${original} ${original}`, original)).toBe(true);
  });
});

describe("buildJargonSystem", () => {
  const prompt = buildJargonSystem();

  it("acota el inventario a cuatro terminos", () => {
    // Without a cap the reviewer listed 19 terms and inflated the note by 33%.
    expect(prompt).toMatch(/MAXIMO 4 terminos/);
  });

  it("excluye lo que no es jerga", () => {
    expect(prompt).toMatch(/numeros de expediente/);
    expect(prompt).toMatch(/juzgados/);
  });

  it("prohibe explicar con otra palabra dificil", () => {
    expect(prompt).toMatch(/pasible/);
  });

  it("pide explicaciones gramaticales con articulo", () => {
    expect(prompt).toMatch(/el cierre del caso sin llegar a juicio/);
  });

  it("plantea la prueba del lector de periodico", () => {
    // Enumerating exclusions did not generalise; the positive test does.
    expect(prompt).toMatch(/PODRIA explicar el termino con sus propias palabras/);
  });

  it("pide juzgar el termino en su contexto", () => {
    expect(prompt).toMatch(/nota deportiva 'penal' no se explica/);
  });
});

describe("filterCommonWords", () => {
  it("descarta las palabras que el barrido explico de mas", () => {
    const terms = [
      { termino: "penal", explicacion_breve: "el tiro desde un punto" },
      { termino: "deuda", explicacion_breve: "el dinero prestado" },
      { termino: "expediente", explicacion_breve: "el conjunto de documentos" },
      { termino: "sobreseimiento", explicacion_breve: "el cierre del caso" },
    ];
    expect(filterCommonWords(terms).map(t => t.termino)).toEqual(["sobreseimiento"]);
  });

  it("es insensible a mayusculas y espacios", () => {
    const terms = [{ termino: "  Crédito ", explicacion_breve: "prestamo" }];
    expect(filterCommonWords(terms)).toEqual([]);
  });

  it("conserva la jerga real", () => {
    const terms = [
      { termino: "prevaricato", explicacion_breve: "dictar una resolucion injusta" },
      { termino: "voto salvado", explicacion_breve: "el voto en contra de un juez" },
    ];
    expect(filterCommonWords(terms)).toHaveLength(2);
  });
});

describe("buildRewriteSystem", () => {
  const prompt = buildRewriteSystem([
    { termino: "sobreseimiento", explicacion_breve: "el cierre del caso" },
  ]);

  it("lista los terminos a explicar", () => {
    expect(prompt).toContain("sobreseimiento: el cierre del caso");
  });

  it("prohibe definiciones en el titular", () => {
    expect(prompt).toMatch(/EL TITULAR NO LLEVA EXPLICACIONES/);
  });

  it("prohibe tocar hechos, cifras y citas", () => {
    expect(prompt).toMatch(/PROHIBIDO/);
    expect(prompt).toMatch(/cifras/);
    expect(prompt).toMatch(/citas textuales/);
  });

  it("explica solo la primera aparicion", () => {
    expect(prompt).toMatch(/primera aparicion/);
  });

  it("evita pegar la definicion a un nombre propio", () => {
    expect(prompt).toMatch(/no a un nombre propio/);
  });
});

describe("buildReviewUser", () => {
  it("entrega titular, bajada y cuerpo etiquetados", () => {
    const text = buildReviewUser({
      title: "Titular",
      description: "Bajada",
      body: "Cuerpo",
    });
    expect(text).toContain("TITULAR:");
    expect(text).toContain("BAJADA:");
    expect(text).toContain("CUERPO:");
  });
});

describe("MIN_LENGTH_RATIO", () => {
  it("no permite que la nota se acorte mas de un diez por ciento", () => {
    expect(MIN_LENGTH_RATIO).toBe(0.9);
  });
});

describe("hasDanglingApposition", () => {
  it("detecta el caso real de la nota 228", () => {
    const bad =
      "hija de un hombre extraditable, persona que puede ser entregada a otro pais por la justicia, Gilbert Bell Fernandez, alias Macho Coca.";
    expect(hasDanglingApposition(bad)).toBe(true);
  });

  it("acepta la reformulacion correcta", () => {
    const good =
      "hija de Gilbert Bell Fernandez, a quien Estados Unidos pide en extradicion, alias Macho Coca.";
    expect(hasDanglingApposition(good)).toBe(false);
  });

  it("acepta la aposicion que explica el termino en su lugar", () => {
    const good =
      "solicito el sobreseimiento definitivo, es decir, el cierre del caso sin llegar a juicio, en la causa que investigaba el robo.";
    expect(hasDanglingApposition(good)).toBe(false);
  });

  it("no marca una enumeracion legitima con nombre propio", () => {
    const fine =
      "El acuerdo lo firmaron tres paises, entre ellos Costa Rica Verde y Panama.";
    expect(hasDanglingApposition(fine)).toBe(false);
  });
});

describe("unwedgeAppositions", () => {
  it("quita la explicacion encajada antes del nombre propio", () => {
    const bad =
      "una mujer de apellidos Bell Jimenez, hija de un hombre extraditable, persona que puede ser entregada a otro pais por la justicia, Gilbert Bell Fernandez, alias Macho Coca.";
    const fixed = unwedgeAppositions(bad);
    expect(fixed).toContain("hija de un hombre extraditable, Gilbert Bell Fernandez");
    expect(fixed).not.toContain("persona que puede ser entregada");
    expect(hasDanglingApposition(fixed)).toBe(false);
  });

  it("no toca un texto sin el defecto", () => {
    const good =
      "solicito el sobreseimiento definitivo, es decir, el cierre del caso sin llegar a juicio, en la causa.";
    expect(unwedgeAppositions(good)).toBe(good);
  });

  it("funciona con tildes, que es el caso que fallo en produccion", () => {
    // `\w` excludes accented letters, so "país"/"Fernández" broke the earlier pattern.
    const real =
      "una mujer de apellidos Bell Jiménez, hija de un hombre extraditable, persona que puede ser entregada a otro país por la justicia, Gilbert Bell Fernández, alias Macho Coca.";
    expect(hasDanglingApposition(real)).toBe(true);
    const fixed = unwedgeAppositions(real);
    expect(fixed).toContain("extraditable, Gilbert Bell Fernández");
    expect(fixed).not.toContain("persona que puede ser entregada");
  });

  it("detecta la variante que empieza con relativo", () => {
    // Second production shape: "extraditable, que puede ser entregado a otro pais, Gilbert…"
    const bad =
      "hija de un hombre extraditable, que puede ser entregado a otro país, Gilbert Bell Fernández, alias Macho Coca.";
    expect(hasDanglingApposition(bad)).toBe(true);
    expect(unwedgeAppositions(bad)).toContain("extraditable, Gilbert Bell Fernández");
  });

  it("no rompe una relativa legitima que no precede a un nombre", () => {
    const fine =
      "El Ministerio Publico indico que la causa, que sigue abierta, continuara este mes.";
    expect(hasDanglingApposition(fine)).toBe(false);
    expect(unwedgeAppositions(fine)).toBe(fine);
  });

  it("detecta la variante con 'es decir' delante del nombre", () => {
    // Third production shape: "extraditable, es decir, la persona que…, Gilbert…"
    const bad =
      "hija de un hombre extraditable, es decir, la persona que puede ser entregada a otro país, Gilbert Bell Fernández, alias Macho Coca.";
    expect(hasDanglingApposition(bad)).toBe(true);
    expect(unwedgeAppositions(bad)).toContain("extraditable, Gilbert Bell Fernández");
  });

  it("conserva la aposicion valida que sigue al termino y no a un nombre", () => {
    const good =
      "solicito el sobreseimiento definitivo, es decir, el cierre del caso sin llegar a juicio, en la causa que investigaba el robo.";
    expect(hasDanglingApposition(good)).toBe(false);
    expect(unwedgeAppositions(good)).toBe(good);
  });
});
