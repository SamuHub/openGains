import { describe, expect, it } from "vitest";
import { sumarDias } from "./comida";
import { balance, basal, gastoAdaptativo, gastoCardio, gastoDia, gastoEntreno, tendenciaPeso } from "./energia";

describe("energía", () => {
  it("calcula el basal como el onboarding", () => {
    expect(basal({ pesoKg: 80, alturaCm: 180, edad: 30, ecuacion: "male" })).toBe(1780);
    expect(basal({ pesoKg: 60, alturaCm: 165, edad: 30, ecuacion: "female" })).toBeCloseTo(1320.25);
  });

  it("suma el entreno sin contar dos veces el reposo", () => {
    expect(gastoEntreno("fuerza", 60, 80)).toBe(320); // (5 − 1) × 80 × 1
    expect(gastoEntreno("movilidad", 30, 80)).toBe(60);
    expect(gastoEntreno("fuerza", 0, 80)).toBe(0);
    expect(gastoCardio(5, 80)).toBe(400);
    expect(gastoCardio(5, 0)).toBe(0);
  });

  it("da el gasto del día y el balance", () => {
    const g = gastoDia({ basal: 1780, entreno: 320, cardio: 400 });
    expect(g.vidaDiaria).toBeCloseTo(356);
    expect(g.total).toBeCloseTo(2856);
    expect(balance(2500, g.total)).toBeCloseTo(-356);
  });

  it("saca la tendencia del peso por mínimos cuadrados", () => {
    expect(tendenciaPeso([{ dia: "2026-12-01", kg: 80 }, { dia: "2026-12-11", kg: 79 }])).toBeCloseTo(-0.1);
    expect(tendenciaPeso([{ dia: "2026-12-01", kg: 80 }])).toBeNull();
    expect(tendenciaPeso([{ dia: "2026-12-01", kg: 80 }, { dia: "2026-12-01", kg: 79 }])).toBeNull();
  });

  it("estima el gasto real con lo comido y el cambio de peso", () => {
    const desde = "2026-11-28", hasta = "2026-12-11"; // 14 días
    const comidas = Array.from({ length: 12 }, (_, i) => ({ dia: sumarDias(desde, i), kcal: 2200 }));
    // Baja 0,5 kg por semana: un déficit de 550 kcal/día sobre lo comido
    const pesos = [0, 7, 13].map((d) => ({ dia: sumarDias(desde, d), kg: 80 - (0.5 / 7) * d }));
    const g = gastoAdaptativo(comidas, pesos, desde, hasta);
    expect(g.ok && Math.round(g.kcal)).toBe(2750);
    expect(g.ok && g.kgPorSemana).toBeCloseTo(-0.5);
  });

  it("no se fía sin datos suficientes", () => {
    const comidas = Array.from({ length: 12 }, (_, i) => ({ dia: sumarDias("2026-11-28", i), kcal: 2000 }));
    const pesos = [{ dia: "2026-11-28", kg: 80 }, { dia: "2026-12-11", kg: 79.5 }];
    expect(gastoAdaptativo(comidas, pesos, "2026-12-01", "2026-12-11")).toEqual({ ok: false, falta: "dias" });
    expect(gastoAdaptativo(comidas.slice(0, 5), pesos, "2026-11-28", "2026-12-11")).toEqual({ ok: false, falta: "comidas" });
    expect(gastoAdaptativo(comidas, pesos, "2026-11-28", "2026-12-11")).toEqual({ ok: false, falta: "pesadas" });
  });
});
