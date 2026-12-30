import { describe, expect, it } from "vitest";
import { gastoEntrenos } from "./energia";
import { rutaMiniLinea } from "./minilinea";

describe("mini línea", () => {
  it("dibuja de arriba (máximo) abajo (mínimo) dentro del margen", () => {
    expect(rutaMiniLinea([2, 1, 0], 106, 26)).toEqual({ d: "M3.0 3.0L53.0 13.0L103.0 23.0", fin: { x: 103, y: 23 } });
    expect(rutaMiniLinea([5, 5], 10, 10)!.d).toBe("M3.0 5.0L7.0 5.0");
    expect(rutaMiniLinea([1], 10, 10)).toBeNull();
  });

  it("suma el gasto de los entrenos del día", () => {
    expect(gastoEntrenos([{ minutos: 60, tipo: "mixta" }, { minutos: 30, tipo: "movilidad" }], 80)).toBe(380);
  });
});
