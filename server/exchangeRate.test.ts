import { describe, expect, it } from "vitest";
import { parseBccrExchangeRate } from "./exchangeRate";

describe("tipo de cambio BCCR", () => {
  it("extrae compra y venta desde el formato público del BCCR", () => {
    expect(
      parseBccrExchangeRate(
        "<section>Compra USD ₡ 446,12</section><section>Venta USD ₡ 451,89</section>"
      )
    ).toEqual({ buy: 446.12, sell: 451.89 });
  });

  it("rechaza una respuesta incompleta para no publicar una cotización errónea", () => {
    expect(parseBccrExchangeRate("Compra USD ₡ 446,12")).toBeNull();
  });
});
