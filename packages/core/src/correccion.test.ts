import { describe, expect, it } from "vitest";
import { corregirEnRutina, corregirKg } from "./correccion";

describe("corregirKg", () => {
  it("suma, resta, dobla y parte por la mitad", () => {
    expect(corregirKg(40, { modo: "sumar", kg: 20 }, "peso_reps")).toBe(60);
    expect(corregirKg(62.5, { modo: "restar", kg: 20 }, "peso_reps")).toBe(42.5);
    expect(corregirKg(12.5, { modo: "doble", kg: 20 }, "peso_reps")).toBe(25);
    expect(corregirKg(22.5, { modo: "mitad", kg: 20 }, "peso_reps")).toBe(11.25);
    expect(corregirKg(0.1, { modo: "sumar", kg: 0.2 }, "peso_reps")).toBe(0.3);
  });
  it("no baja de 0", () => expect(corregirKg(15, { modo: "restar", kg: 20 }, "peso_reps")).toBe(0));
  it("con lastre o asistencia, sin kilos es solo el cuerpo", () => {
    expect(corregirKg(0, { modo: "sumar", kg: 5 }, "lastre")).toBe(0);
    expect(corregirKg(10, { modo: "sumar", kg: 5 }, "asistencia")).toBe(15);
    expect(corregirKg(0, { modo: "sumar", kg: 20 }, "peso_reps")).toBe(20); // la barra sola, apuntada como 0
  });
  it("lo que no tiene kilos se queda igual", () => {
    expect(corregirKg(null, { modo: "sumar", kg: 20 }, "peso_reps")).toBeNull();
    expect(corregirKg(10, { modo: "sumar", kg: 20 }, "reps")).toBe(10);
  });
});

it("corregirEnRutina solo cambia ese ejercicio", () => {
  const ej = (ejercicioId: string, kg: number | null) => ({ ejercicioId, kg, series: 3, repsMin: 8, repsMax: 10, segundos: null, descanso: null });
  expect(corregirEnRutina([ej("a", 40), ej("b", 40), ej("a", null)], "a", { modo: "sumar", kg: 20 }, "peso_reps")).toEqual([ej("a", 60), ej("b", 40), ej("a", null)]);
});
