import { describe, expect, it } from "vitest";
import { cambiarEnRutina, puedePasar } from "./traspaso";

describe("pasar series a otro ejercicio", () => {
  it("solo entre los que se registran igual, y de repeticiones a lastre", () => {
    expect(puedePasar("peso_reps", "peso_reps")).toBe(true);
    expect(puedePasar("reps", "lastre")).toBe(true);
    expect(puedePasar("lastre", "reps")).toBe(false);
    expect(puedePasar("peso_reps", "asistencia")).toBe(false);
    expect(puedePasar("peso_reps", "tiempo")).toBe(false);
  });

  it("en la rutina cambia el ejercicio y deja lo demás", () => {
    const x = { ejercicioId: "a", series: 4, repsMin: 6, repsMax: 8, kg: 60, segundos: null, descanso: 90 };
    const y = { ...x, ejercicioId: "b", kg: 20 };
    expect(cambiarEnRutina([x, y], "a", "c")).toEqual([{ ...x, ejercicioId: "c" }, y]);
  });
});
