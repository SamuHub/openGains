import { describe, expect, it } from "vitest";
import { textoMarca, unidadMarca, valorMarca } from "./marcas";

const ej = (registro: string, tipo = "fuerza") => ({ registro, tipo }) as Parameters<typeof unidadMarca>[0];
const serie = (o: Partial<Parameters<typeof valorMarca>[0]>) => ({ kg: null, reps: null, segundos: null, tipo: "normal", hecha: 1, ...o }) as Parameters<typeof valorMarca>[0];

describe("marcas", () => {
  it("elige la unidad según el ejercicio", () => {
    expect(unidadMarca(ej("peso_reps"))).toBe("kg");
    expect(unidadMarca(ej("lastre"))).toBe("kg");
    expect(unidadMarca(ej("reps"))).toBe("reps");
    expect(unidadMarca(ej("tiempo"))).toBe("s");
    expect(unidadMarca(ej("tiempo", "movilidad"))).toBeNull();
    expect(unidadMarca(ej("asistencia"))).toBeNull();
  });

  it("mide la serie según el ejercicio y descarta las que no cuentan", () => {
    const barra = ej("peso_reps");
    expect(valorMarca(serie({ kg: 100, reps: 3 }), barra)).toBe(100);
    expect(valorMarca(serie({ kg: 100, reps: 0 }), barra)).toBe(0);
    expect(valorMarca(serie({ kg: 100, reps: 3, hecha: 0 }), barra)).toBe(0);
    expect(valorMarca(serie({ kg: 100, reps: 3, tipo: "calentamiento" }), barra)).toBe(0);
    expect(valorMarca(serie({ kg: 100, reps: 3, borrado: 1 }), barra)).toBe(0);
    expect(valorMarca(serie({ reps: 12 }), ej("reps"))).toBe(12);
    expect(valorMarca(serie({ segundos: 75 }), ej("tiempo"))).toBe(75);
    expect(valorMarca(serie({ kg: 0, reps: 8 }), ej("lastre"))).toBe(0);
  });

  it("escribe la cifra y la unidad", () => {
    expect(textoMarca(100, "kg")).toEqual({ cifra: "100", unidad: "kg" });
    expect(textoMarca(62.5, "kg")).toEqual({ cifra: "62,5", unidad: "kg" });
    expect(textoMarca(30, "s")).toEqual({ cifra: "30", unidad: "s" });
    expect(textoMarca(120, "s")).toEqual({ cifra: "2", unidad: "min" });
  });
});
