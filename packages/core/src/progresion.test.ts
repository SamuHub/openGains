import { describe, expect, it } from "vitest";
import type { Composicion } from "./cuerpo";
import { aUnPaso, diasDesdeUltimo, evolucionMarca, metaRecord, recomposicion, saltoPeso, vuelta, vueltaReciente } from "./progresion";

type S = Parameters<typeof aUnPaso>[0][number];
const s = (o: Partial<S>): S => ({ kg: null, reps: null, segundos: null, tipo: "normal", hecha: 1, ...o }) as S;
const DIA = 86_400_000;

describe("progresión en el entreno", () => {
  it("sube el peso según el material", () => {
    expect([saltoPeso("Barra"), saltoPeso("Mancuernas"), saltoPeso("Kettlebell")]).toEqual([2.5, 2, 4]);
  });

  it("avisa cuando la serie está a un paso del récord", () => {
    const previas = [s({ kg: 60, reps: 8 }), s({ kg: 62.5, reps: 6 }), s({ kg: 60, reps: 12, tipo: "calentamiento" })];
    expect(aUnPaso(previas, { kg: 60, reps: 8, segundos: null }, "peso_reps")).toEqual({ kg: 60, reps: 9, segundos: null });
    expect(aUnPaso(previas, { kg: 60, reps: 7, segundos: null }, "peso_reps")?.reps).toBe(9);
    expect(aUnPaso(previas, { kg: 60, reps: 6, segundos: null }, "peso_reps")).toBeNull();
    expect(aUnPaso(previas, { kg: 60, reps: 9, segundos: null }, "peso_reps")).toBeNull(); // ya sería récord
    expect(aUnPaso(previas, { kg: 65, reps: 5, segundos: null }, "peso_reps")).toBeNull(); // nunca con ese peso
    expect(aUnPaso([s({ reps: 15 })], { kg: null, reps: 14, segundos: null }, "reps")?.reps).toBe(16);
    expect(aUnPaso([s({ segundos: 65 })], { kg: null, reps: null, segundos: 60 }, "tiempo")?.segundos).toBe(65);
    expect(aUnPaso([s({ segundos: 90 })], { kg: null, reps: null, segundos: 60 }, "tiempo")).toBeNull();
  });

  it("da la meta del récord solo si corresponde a lo que se ve en «Anterior»", () => {
    const previas = [s({ kg: 135, reps: 10 }), s({ kg: 135, reps: 9 }), s({ kg: 140, reps: 8 })];
    const plan = (kg: number | null, reps: number | null, segundos: number | null = null) => ({ kg, reps, segundos });
    expect(metaRecord(previas, plan(135, 10), plan(135, 10), "peso_reps")).toBe(11);
    expect(metaRecord(previas, plan(135, 9), plan(135, 9), "peso_reps")).toBe(11);
    expect(metaRecord(previas, plan(140, 8), plan(135, 10), "peso_reps")).toBeNull(); // otros kilos
    expect(metaRecord(previas, plan(135, 10), null, "peso_reps")).toBeNull(); // no hay nada que tachar
    expect(metaRecord([s({ kg: null, reps: 8 })], plan(0, 8), plan(null, 8), "lastre")).toBe(9);
    expect(metaRecord([s({ reps: 15 })], plan(null, 15), plan(null, 15), "reps")).toBe(16);
    expect(metaRecord([s({ segundos: 65 })], plan(null, null, 60), plan(null, null, 60), "tiempo")).toBe(66); // con 65 solo se iguala
  });

  it("reconoce la vuelta tras una semana o más sin entrenar", () => {
    const d = (dia: number, hora = 18) => new Date(2026, 11, dia, hora).getTime();
    const fechas = [d(1), d(3), d(14, 9)];
    expect(diasDesdeUltimo(fechas, d(14, 9))).toBe(11);
    expect(vuelta(fechas, d(14, 9))).toBe(11);
    expect(vuelta(fechas, d(14, 20))).toBe(11); // otro entreno el mismo día también lo es
    expect(vuelta(fechas, d(9))).toBeNull(); // 6 días
    expect(vuelta(fechas, d(10))).toBe(7);
    expect(vuelta([], d(10))).toBeNull(); // el primero de todos no es una vuelta
    expect(vueltaReciente(fechas, d(16))).toBe(11);
    expect(vueltaReciente(fechas, d(22))).toBeNull(); // pasó hace más de una semana
    expect(vueltaReciente([d(1), d(3)], d(5))).toBeNull();
  });

  it("compara la primera vez, o una fecha, con la mejor marca", () => {
    const ses = [{ fecha: 30, valores: [60, 70] }, { fecha: 10, valores: [40, 0] }, { fecha: 20, valores: [55] }, { fecha: 40, valores: [65] }];
    expect(evolucionMarca(ses)).toEqual({ antes: 40, ahora: 70, desde: 10, sesiones: 4 });
    expect(evolucionMarca(ses, 25)).toEqual({ antes: 55, ahora: 70, desde: 20, sesiones: 4 });
    expect(evolucionMarca(ses, 5)?.antes).toBe(40); // nada antes: desde la primera
    expect(evolucionMarca(ses, 50)).toBeNull(); // nada después de la de partida
    expect(evolucionMarca([{ fecha: 1, valores: [50] }])).toBeNull();
  });

  it("mide la recomposición con la tendencia de 12 semanas", () => {
    const m = (dia: string, kg: number, grasaPct: number): Composicion => ({
      dia, kg, grasaPct, grasaKg: kg * grasaPct / 100, magraKg: kg * (1 - grasaPct / 100),
      aguaPct: null, musculoPct: null, huesoKg: null, imc: null, bmr: null, amr: null,
    });
    const medidas = [m("2026-08-01", 80, 25), m("2026-10-01", 80, 22), m("2026-10-29", 80, 21), m("2026-11-26", 80, 20), m("2026-12-20", 80, 19)];
    const r = recomposicion(medidas, "2026-12-23")!;
    expect(r.desde).toBe("2026-10-01"); // la de agosto queda fuera de las 12 semanas
    expect(r.semanas).toBe(11);
    expect(r.grasaKg.sentido).toBe("baja");
    expect(r.magraKg.sentido).toBe("sube");
    expect(r.grasaKg.diferencia).toBeCloseTo(-r.magraKg.diferencia, 6); // mismo peso: lo que pierde la grasa lo gana la magra
    expect(recomposicion(medidas.slice(3), "2026-12-23")).toBeNull(); // dos medidas
    expect(recomposicion([m("2026-12-01", 80, 20), m("2026-12-10", 80, 20), m("2026-12-20", 80, 19)], "2026-12-23")).toBeNull(); // menos de 4 semanas
  });
});
