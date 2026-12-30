import { describe, expect, it } from "vitest";
import { aplicarPendientes, type ComidaDia, encolar, type Operacion, type ResumenPendiente } from "./cola";

const r = (kcal: number, momento = "2026-12-11T14:00:00+01:00"): ResumenPendiente =>
  ({ tipo: "lunch", momento, kcal, proteina: 10, hidratos: 20, grasa: 5, nombres: ["Arroz"] });

describe("cola de la comida", () => {
  it("junta las operaciones de una misma comida", () => {
    const crear: Operacion = { comida: "a", tipo: "crear", dia: "2026-12-11", resumen: r(500) };
    expect(encolar(encolar([], crear), { comida: "a", tipo: "editar", dia: "2026-12-11", resumen: r(600) }))
      .toEqual([{ comida: "a", tipo: "crear", dia: "2026-12-11", resumen: r(600) }]);
    expect(encolar([crear], { comida: "a", tipo: "eliminar", dia: "2026-12-11" })).toEqual([]);
    const editar: Operacion = { comida: "b", tipo: "editar", dia: "2026-12-12", resumen: r(1) };
    expect(encolar([{ comida: "b", tipo: "editar", dia: "2026-12-11", resumen: r(9) }], editar))
      .toEqual([{ ...editar, diaAnterior: "2026-12-11" }]);
    expect(encolar([crear, editar], { comida: "b", tipo: "eliminar", dia: "2026-12-11" }).map((o) => o.tipo)).toEqual(["crear", "eliminar"]);
  });

  it("pinta el día con lo pendiente y recalcula los totales", () => {
    const servidor: ComidaDia[] = [
      { id: "x", meal_type: "breakfast", logged_at: "2026-12-11T08:00:00+01:00", calories: "300", protein: "10", carbohydrates: "40", fat: "8" },
      { id: "y", meal_type: "dinner", logged_at: "2026-12-11T21:00:00+01:00", calories: "700", protein: "30", carbohydrates: "60", fat: "20" },
      { id: "z", meal_type: "snack", logged_at: "2026-12-11T18:00:00+01:00", calories: "200", protein: "5", carbohydrates: "30", fat: "5" },
    ];
    const cola: Operacion[] = [
      { comida: "n", tipo: "crear", dia: "2026-12-11", resumen: r(500) },
      { comida: "y", tipo: "eliminar", dia: "2026-12-11" },
      { comida: "x", tipo: "editar", dia: "2026-12-11", resumen: r(350, "2026-12-11T08:30:00+01:00") },
      { comida: "z", tipo: "editar", dia: "2026-12-10", resumen: r(200) }, // se movió a otro día
      { comida: "m", tipo: "crear", dia: "2026-12-12", resumen: r(999) },
    ];
    const { comidas, totales } = aplicarPendientes("2026-12-11", servidor, cola);
    expect(comidas.map((c) => [c.id, c.pendiente ?? null])).toEqual([["x", "guardar"], ["n", "guardar"]]);
    expect(totales).toEqual({ calories: 850, protein: 20, carbohydrates: 40, fat: 10 });
  });

  it("una operación fallida se ve pero no oculta lo guardado", () => {
    const { comidas } = aplicarPendientes("2026-12-11", [], [{ comida: "n", tipo: "crear", dia: "2026-12-11", resumen: r(1), error: "Hay datos que no son válidos." }]);
    expect(comidas[0]!.pendiente).toBe("error");
  });
});
