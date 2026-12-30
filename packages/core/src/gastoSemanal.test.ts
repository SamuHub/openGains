import { describe, expect, it } from "vitest";
import { sumarDias } from "./comida";
import { gastoDia } from "./energia";
import {
  VIDA_DIARIA, balanceSemana, diaDePesarse, mantenimientoEstimado, mantenimientoMedido, propuestaCorreccion, recalculoPendiente,
} from "./gastoSemanal";

describe("vida diaria en el gasto del día", () => {
  it("sin pasos usa la del plan y con pasos suma lo que el trabajo añade sobre estar sentado", () => {
    expect(gastoDia({ basal: 1800 }).vidaDiaria).toBeCloseTo(360);
    expect(gastoDia({ basal: 1800, vida: VIDA_DIARIA.physical }).total).toBeCloseTo(2700);
    expect(gastoDia({ basal: 1800, andar: 200 }).vidaDiaria).toBeCloseTo(180);
    expect(gastoDia({ basal: 1800, andar: 200, vida: VIDA_DIARIA.standing }).vidaDiaria).toBeCloseTo(180 + 270);
  });
});

describe("mantenimiento", () => {
  it("estima con el día a día y los entrenos de una hora de fuerza, como el servicio", () => {
    // 1780 × 1,2 + 4 × 4 × 80 / 7
    expect(mantenimientoEstimado({ basal: 1780, vida: 0.2, entrenosSemana: 4, pesoKg: 80 })).toBeCloseTo(2318.857, 3);
    expect(mantenimientoEstimado({ basal: 1780, vida: 0.35, entrenosSemana: 0, pesoKg: 80 })).toBeCloseTo(2403);
  });

  it("mide la media de los días completos y cuenta como descanso los que no tienen nada", () => {
    const hoy = "2026-12-22";
    const dias = [
      { dia: "2026-12-21", entreno: 280, cardio: 0, andar: 150 },
      { dia: "2026-12-20", entreno: 0, cardio: 600, andar: null },
      { dia: hoy, entreno: 5000, cardio: 0, andar: null }, // hoy no cuenta
    ];
    const r = mantenimientoMedido({ dias, basal: 1000, vida: 0.2, desde: "2026-01-01", hoy })!;
    expect(r.dias).toBe(28);
    // 26 días de descanso (1200), uno con entreno y pasos (1000 + 100 + 150 + 280) y otro con actividad (1200 + 600)
    expect(r.kcal).toBeCloseTo((26 * 1200 + 1530 + 1800) / 28);
  });

  it("no mide con menos de 14 días desde el primer dato", () => {
    expect(mantenimientoMedido({ dias: [], basal: 1000, vida: 0.2, desde: "2026-12-09", hoy: "2026-12-22" })).toBeNull();
    expect(mantenimientoMedido({ dias: [], basal: 1000, vida: 0.2, desde: "2026-12-08", hoy: "2026-12-22" })).toEqual({ kcal: 1200, dias: 14 });
  });
});

describe("recalculado semanal", () => {
  it("el día de pesarse es el último lunes, o el día elegido", () => {
    expect(diaDePesarse("2026-12-21")).toBe("2026-12-21"); // lunes
    expect(diaDePesarse("2026-12-27")).toBe("2026-12-21"); // domingo
    expect(diaDePesarse("2026-12-22", 3)).toBe("2026-12-16"); // miércoles anterior
  });

  it("toca recalcular cuando el último es de antes del día de pesarse", () => {
    const plan = (effective_from: string | null) => ({ active: true, correction_kcal: 0, weekly: effective_from ? { effective_from, maintenance_calories: "2300" } : null });
    expect(recalculoPendiente(plan("2026-12-14"), "2026-12-22")).toBe(true);
    expect(recalculoPendiente(plan("2026-12-21"), "2026-12-22")).toBe(false);
    expect(recalculoPendiente(plan("2026-12-22"), "2026-12-27")).toBe(false);
    expect(recalculoPendiente(plan(null), "2026-12-22")).toBe(true);
    expect(recalculoPendiente({ ...plan("2026-12-01"), active: false }, "2026-12-22")).toBe(false);
    expect(recalculoPendiente(null, "2026-12-22")).toBe(false);
  });
});

describe("propuesta de corrección con la báscula", () => {
  const hoy = "2026-12-22";
  const basal = 1800;
  const diasAtras = (n: number) => Array.from({ length: n }, (_, i) => sumarDias(hoy, -1 - i));
  const comidas = diasAtras(28).map((dia) => ({ dia, kcal: 2000 }));
  // Baja 0,25 kg por semana: gasto real 2000 + 0,25 / 7 × 7700 = 2275
  const pesos = [0, 7, 14, 21, 27].map((n) => ({ dia: sumarDias(hoy, -28 + n), kg: 80 - (0.25 / 7) * n }));

  it("propone la diferencia redondeada a 10 y con tope de ±200", () => {
    expect(propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento: 2400 })).toMatchObject({ delta: -130, kgPorSemana: expect.closeTo(-0.25, 5) });
    expect(propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento: 2600 })!.delta).toBe(-200);
    expect(propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento: 2000 })!.delta).toBe(200);
  });

  it("no propone nada pequeño, sin datos suficientes ni antes de 4 semanas de la última revisión", () => {
    expect(propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento: 2300 })).toBeNull();
    expect(propuestaCorreccion({ comidas: comidas.slice(0, 19), pesos, basal, hoy, mantenimiento: 2400 })).toBeNull();
    expect(propuestaCorreccion({ comidas, pesos: pesos.slice(0, 3), basal, hoy, mantenimiento: 2400 })).toBeNull();
    // Cuatro pesadas en días seguidos (báscula automática) solo miden el agua.
    const seguidas = [18, 19, 20, 21].map((d, i) => ({ dia: `2026-12-${d}`, kg: 80 - i * 0.4 }));
    expect(propuestaCorreccion({ comidas, pesos: seguidas, basal, hoy, mantenimiento: 2400 })).toBeNull();
    expect(propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento: 2400, revisadaEl: "2026-12-01" })).toBeNull();
    expect(propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento: 2400, revisadaEl: "2026-11-24" })).not.toBeNull();
  });

  it("no cuenta los días apuntados a medias, por debajo de la mitad del basal", () => {
    const conMedias = (n: number, kcal: number) => comidas.map((c, i) => (i < n ? { ...c, kcal } : c));
    const entera = propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento: 2400 });
    expect(propuestaCorreccion({ comidas: conMedias(8, 466), pesos, basal, hoy, mantenimiento: 2400 })).toEqual(entera);
    // Con 9 a medias quedan 19 completos: faltan datos.
    expect(propuestaCorreccion({ comidas: conMedias(9, 466), pesos, basal, hoy, mantenimiento: 2400 })).toBeNull();
    // Justo la mitad ya cuenta: (8 × 900 + 20 × 2000) / 28 + 275 = 1961
    expect(propuestaCorreccion({ comidas: conMedias(8, 900), pesos, basal, hoy, mantenimiento: 2100 })!.real).toBeCloseTo(1960.7, 1);
  });
});

describe("balance de la semana", () => {
  it("suma de lunes a hoy solo los días con comida", () => {
    const dias = [
      { dia: "2026-12-20", comido: 3000, gasto: 2000 }, // domingo anterior
      { dia: "2026-12-21", comido: 1800, gasto: 2300 },
      { dia: "2026-12-22", comido: 2100, gasto: 2200 },
      { dia: "2026-12-23", comido: 0, gasto: 2200 },
    ];
    expect(balanceSemana(dias, "2026-12-23")).toEqual({ kcal: -600, dias: 2 });
    expect(balanceSemana(dias.slice(0, 1), "2026-12-23")).toBeNull();
  });
});
