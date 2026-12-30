import { describe, expect, it } from "vitest";
import { extremos, progresoCombinado, semanasEntre } from "./combinado";
import type { Entrada } from "./estadisticas";
import { rutaMiniLinea } from "./minilinea";
import type { Serie } from "./tipos";

let n = 0;
const serie = (p: Partial<Serie>): Serie => ({
  id: String(n++), sesionId: "s", bloqueId: "b", orden: n, tipo: "normal", kg: null, reps: null,
  segundos: null, metros: null, hecha: 1, hechaEn: 0, actualizado: 0, ...p,
});
const t = (s: string) => new Date(s).getTime();
const banca = { id: "banca", registro: "peso_reps" as const, principal: ["pecho"], secundarios: [], tipo: "fuerza" as const };
const sentadilla = { id: "sentadilla", registro: "peso_reps" as const, principal: ["cuadriceps"], secundarios: [], tipo: "fuerza" as const };
const dominadas = { id: "dominadas", registro: "reps" as const, principal: ["dorsal"], secundarios: [], tipo: "fuerza" as const };

describe("progreso combinado", () => {
  it("parte el periodo en semanas de lunes, también con el cambio de hora", () => {
    // El 25 de octubre de 2026 cambia la hora en Madrid
    const s = semanasEntre(t("2026-10-14T12:00"), t("2026-11-03T00:00"));
    expect(s.map((x) => new Date(x).getDay())).toEqual([1, 1, 1, 1]);
    expect(s.map((x) => new Date(x).getDate())).toEqual([12, 19, 26, 2]);
  });

  it("junta por semana la media del peso, el 1RM del ejercicio principal y el volumen", () => {
    const entradas: Entrada[] = [
      { sesionId: "a", fecha: t("2026-11-02T18:00"), ejercicio: banca, series: [serie({ kg: 60, reps: 10 }), serie({ kg: 40, reps: 10, tipo: "calentamiento" })] },
      { sesionId: "a", fecha: t("2026-11-02T18:00"), ejercicio: sentadilla, series: [serie({ kg: 100, reps: 5 })] },
      { sesionId: "b", fecha: t("2026-11-05T18:00"), ejercicio: banca, series: [serie({ kg: 62.5, reps: 8 }), serie({ kg: 70, reps: 3, hecha: 0 })] },
      { sesionId: "c", fecha: t("2026-11-18T18:00"), ejercicio: banca, series: [serie({ kg: 65, reps: 8 })] },
      { sesionId: "c", fecha: t("2026-11-18T18:00"), ejercicio: dominadas, series: [serie({ reps: 10 })] },
    ];
    const pesos = [{ dia: "2026-11-02", kg: 80 }, { dia: "2026-11-04", kg: 79 }, { dia: "2026-11-19", kg: 78.5 }, { dia: "2026-10-01", kg: 90 }];
    const r = progresoCombinado({ entradas, pesos, desde: t("2026-11-02T00:00"), hasta: t("2026-11-23T00:00"), op: { pesoCorporal: 80, pctPesoCorporal: 1 } });
    expect(r.ejercicioId).toBe("banca");
    expect(r.semanas.map((s) => s.peso)).toEqual([79.5, null, 78.5]);
    expect(r.semanas.map((s) => s.e1rm)).toEqual([80, null, 65 * (1 + 8 / 30)]); // 60 × (1 + 10/30) = 80 > 62,5 × 1,27
    expect(r.semanas.map((s) => s.volumen)).toEqual([600 + 500 + 500, 0, 520 + 800]);
  });

  it("si dos ejercicios tienen las mismas sesiones, el principal es el de más volumen", () => {
    const curl = { ...banca, id: "curl" };
    const entradas: Entrada[] = [
      { sesionId: "a", fecha: t("2026-11-02T18:00"), ejercicio: curl, series: [serie({ kg: 15, reps: 10 })] },
      { sesionId: "a", fecha: t("2026-11-02T18:00"), ejercicio: sentadilla, series: [serie({ kg: 100, reps: 5 })] },
    ];
    expect(progresoCombinado({ entradas, pesos: [], desde: t("2026-11-02T00:00"), hasta: t("2026-11-09T00:00") }).ejercicioId).toBe("sentadilla");
  });

  it("sin ejercicios con carga no hay 1RM, y la mini línea salta los huecos sin perder su sitio", () => {
    const r = progresoCombinado({ entradas: [], pesos: [], desde: t("2026-11-02T00:00"), hasta: t("2026-11-09T00:00") });
    expect(r).toEqual({ ejercicioId: null, semanas: [{ inicio: t("2026-11-02T00:00"), peso: null, e1rm: null, volumen: 0 }] });
    expect(rutaMiniLinea([1, null, 0], 106, 26)).toEqual({ d: "M3.0 3.0L103.0 23.0", fin: { x: 103, y: 23 } });
    expect(extremos([null, 80, null, 78])).toEqual({ primero: 80, ultimo: 78 });
    expect(extremos([null, 80])).toBeNull();
  });
});
