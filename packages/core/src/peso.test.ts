import { describe, expect, it } from "vitest";
import { conPesoDeNutricion, ultimoPeso } from "./peso";

describe("peso único", () => {
  it("toma la medida más reciente", () => {
    expect(ultimoPeso([{ measured_on: "2026-12-01", weight_kg: "78.40" }, { measured_on: "2026-12-09", weight_kg: 77.9 }, { measured_on: "2026-11-01", weight_kg: "80" }]))
      .toEqual({ kg: 77.9, dia: "2026-12-09" });
    expect(ultimoPeso([])).toBeNull();
    expect(ultimoPeso(undefined)).toBeNull();
    expect(ultimoPeso([{ measured_on: "2026-12-01", weight_kg: "0" }])).toBeNull();
  });

  it("solo la dueña del móvil usa el peso de nutrición", () => {
    const a = { pesoCorporal: 70, pctPesoCorporal: 1 };
    expect(conPesoDeNutricion(a, true, 77.9)).toEqual({ pesoCorporal: 77.9, pctPesoCorporal: 1 });
    expect(conPesoDeNutricion(a, false, 77.9)).toBe(a);
    expect(conPesoDeNutricion(a, true, null)).toBe(a);
  });
});
