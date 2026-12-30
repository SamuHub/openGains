import { describe, expect, it } from "vitest";
import type { Entrada } from "./estadisticas";
import type { Serie } from "./tipos";
import {
  alturaEquivalente, calcularResumen, claveResumen, type DatosResumen, disponible, maratones, periodoDe, pesoEquivalente,
  resumenesRecientes, resumenNuevo, tituloResumen, ultimoPeriodo,
} from "./resumen";

const serie = (kg: number, reps: number, extra: Partial<Serie> = {}): Serie =>
  ({ id: `${kg}-${reps}-${Math.random()}`, bloqueId: "b", sesionId: "s", orden: 0, tipo: "normal", kg, reps, segundos: null, metros: null, hecha: 1, actualizado: 0, ...extra }) as Serie;
const banca: Entrada["ejercicio"] = { id: "banca", registro: "peso_reps", principal: ["pecho"], secundarios: ["triceps"], tipo: "fuerza" };
const remo: Entrada["ejercicio"] = { id: "remo", registro: "peso_reps", principal: ["dorsal"], secundarios: ["biceps"], tipo: "fuerza" };
const entrada = (sesionId: string, ejercicio: Entrada["ejercicio"], series: Serie[]): Entrada => ({ sesionId, fecha: 0, ejercicio, series });

describe("periodos", () => {
  it("semana de lunes a domingo, mes y año", () => {
    expect(periodoDe("semana", "2026-12-10")).toEqual({ tipo: "semana", inicio: "2026-12-07", fin: "2026-12-13" });
    expect(periodoDe("mes", "2026-02-10")).toEqual({ tipo: "mes", inicio: "2026-02-01", fin: "2026-02-28" });
    expect(periodoDe("mes", "2028-02-10").fin).toBe("2028-02-29");
    expect(periodoDe("año", "2026-06-01")).toEqual({ tipo: "año", inicio: "2026-01-01", fin: "2026-12-31" });
  });
  it("se abren el último día desde las 20:00", () => {
    expect(ultimoPeriodo("semana", "2026-12-13", 19).inicio).toBe("2026-11-30");
    expect(ultimoPeriodo("semana", "2026-12-13", 20).inicio).toBe("2026-12-07");
    expect(ultimoPeriodo("mes", "2026-12-31", 20).inicio).toBe("2026-12-01");
    expect(ultimoPeriodo("mes", "2026-12-15", 23).inicio).toBe("2026-11-01");
    expect(ultimoPeriodo("año", "2026-12-31", 21).inicio).toBe("2026-01-01");
    expect(ultimoPeriodo("año", "2026-12-31", 9).inicio).toBe("2025-01-01");
    const p = periodoDe("semana", "2026-12-10");
    expect(disponible(p, "2026-12-13", 19)).toBe(false);
    expect(disponible(p, "2026-12-13", 20)).toBe(true);
    expect(disponible(p, "2026-12-14", 0)).toBe(true);
  });
  it("Inicio avisa del más importante sin ver y solo unos días", () => {
    expect(resumenNuevo("2026-12-13", 21, new Set())).toEqual(periodoDe("semana", "2026-12-13"));
    expect(resumenNuevo("2026-12-15", 10, new Set())?.inicio).toBe("2026-12-07");
    expect(resumenNuevo("2026-12-16", 10, new Set())).toBeNull();
    expect(resumenNuevo("2026-12-13", 21, new Set(["semana:2026-12-07"]))).toBeNull();
    // El 31 de diciembre a las 20:00 se abren a la vez el año, el mes y la semana: primero el año.
    expect(resumenNuevo("2026-12-31", 20, new Set())?.tipo).toBe("año");
    expect(resumenNuevo("2026-12-31", 20, new Set(["año:2026-01-01"]))?.tipo).toBe("mes");
  });
  it("los recientes, sin los de antes de empezar", () => {
    const r = resumenesRecientes("2026-12-12", 10);
    expect(r.map(claveResumen)).toEqual(["semana:2026-11-30", "mes:2026-11-01", "semana:2026-11-23", "semana:2026-11-16",
      "semana:2026-11-09", "mes:2026-10-01", "mes:2026-09-01", "año:2025-01-01"]);
    expect(resumenesRecientes("2026-12-12", 10, undefined, "2026-11-20").map(claveResumen)).toEqual(["semana:2026-11-30", "mes:2026-11-01", "semana:2026-11-23", "semana:2026-11-16"]);
    expect(resumenesRecientes("2026-12-31", 21).slice(0, 3).map(claveResumen)).toEqual(["año:2026-01-01", "mes:2026-12-01", "semana:2026-12-21"]);
  });
  it("títulos", () => {
    expect(tituloResumen(periodoDe("semana", "2026-12-10"))).toEqual({ titulo: "Tu semana", fechas: "Del 7 al 13 de diciembre", corto: "7–13 dic" });
    expect(tituloResumen(periodoDe("semana", "2026-12-01"))).toMatchObject({ fechas: "Del 30 nov al 6 dic", corto: "30 nov–6 dic" });
    expect(tituloResumen(periodoDe("mes", "2026-11-01"))).toEqual({ titulo: "Tu noviembre", fechas: "Noviembre de 2026", corto: "Noviembre" });
    expect(tituloResumen(periodoDe("año", "2026-11-01")).titulo).toBe("Tu 2026");
  });
});

describe("calcularResumen", () => {
  const base: DatosResumen = {
    periodo: periodoDe("semana", "2026-12-10"),
    sesiones: [
      { id: "antes", dia: "2026-12-01", hora: 18, segundos: 3600 },
      { id: "a", dia: "2026-12-07", hora: 18, segundos: 3600 },
      { id: "b", dia: "2026-12-09", hora: 19, segundos: 20 * 3600 },
      { id: "c", dia: "2026-12-11", hora: 8, segundos: 1800 },
      { id: "vacia", dia: "2026-12-12", hora: 8, segundos: 600 },
    ],
    entradas: [
      entrada("antes", banca, [serie(80, 5)]),
      entrada("a", banca, [serie(80, 5), serie(85, 5), serie(40, 10, { tipo: "calentamiento" })]),
      entrada("b", remo, [serie(60, 10)]),
      entrada("c", banca, [serie(70, 8)]),
      entrada("vacia", remo, [serie(60, 10, { hecha: 0 })]),
    ],
    actividades: [
      { dia: "2026-12-02", deporte: "carrera", segundos: 1800, metros: 5000, desnivel: 20 },
      { dia: "2026-12-08", deporte: "carrera", segundos: 3000, metros: 10_000, desnivel: 80 },
      { dia: "2026-12-12", deporte: "bloque", segundos: 5400, metros: 0, desnivel: 0 },
      { dia: "2026-12-13", deporte: "carrera", segundos: 1500, metros: 5000, desnivel: 20 },
    ],
    comidas: [
      { dia: "2026-12-07", kcal: 2000, proteina: 150, objetivo: 2000 },
      { dia: "2026-12-08", kcal: 2500, proteina: 130, objetivo: 2000 },
      { dia: "2026-12-10", kcal: 1900, proteina: 140, objetivo: null },
    ],
    tolerancia: 0.1,
    pesos: [{ dia: "2026-12-05", kg: 80 }, { dia: "2026-12-12", kg: 79.3 }],
  };

  it("gym: entrenos con series hechas, tiempo con tope, récords y estrella", () => {
    const g = calcularResumen(base).gym!;
    expect(g.entrenos).toBe(3);
    expect(g.antes).toBe(1);
    expect(g.segundos).toBe(3600 + 3 * 3600 + 1800);
    expect(g.series).toBe(4);
    expect(g.volumen).toBe(80 * 5 + 85 * 5 + 600 + 560);
    expect(g.estrella).toEqual({ ejercicioId: "banca", series: 3 });
    expect(g.musculo).toBe("pecho");
    // El remo es nuevo (no es récord); la banca sube de 80 × 5 a 85 × 5.
    expect(g.records.map((r) => [r.ejercicioId, r.kg, r.reps])).toEqual([["banca", 85, 5]]);
    expect(g.diaFavorito).not.toBeNull();
    expect(g.franja).toBe("tarde");
  });
  it("actividad: la semana frente a la anterior y la más larga por distancia", () => {
    const a = calcularResumen(base).actividad!;
    expect(a.veces).toBe(3);
    expect(a.antes).toBe(1);
    expect(a.metros).toBe(15_000);
    expect(a.metrosAntes).toBe(5000);
    expect(a.deportes[0]).toEqual({ deporte: "carrera", veces: 2, segundos: 4500 });
    expect(a.masLarga?.metros).toBe(10_000);
  });
  it("comida, peso, días y frase", () => {
    const r = calcularResumen(base);
    expect(r.comida).toEqual({ dias: 3, total: 7, mediaKcal: 6400 / 3, mediaProteina: 140, dentro: 1, conObjetivo: 2, racha: 2 });
    expect(r.peso?.ultimo).toBe(79.3);
    expect(r.peso?.cambio).toBeCloseTo(-0.7);
    // Pesadas separadas más que el periodo: cuenta el ritmo durante los días del periodo.
    const largo = calcularResumen({ ...base, pesos: [{ dia: "2026-12-04", kg: 81 }, { dia: "2026-12-13", kg: 80.1 }] });
    expect(largo.peso?.cambio).toBeCloseTo(-0.7);
    expect(r.dias).toHaveLength(7);
    expect(r.dias[0]).toEqual({ dia: "2026-12-07", gym: true, actividad: false, comida: true });
    expect(r.activos).toBe(6);
    expect(r.frase.texto.length).toBeGreaterThan(0);
  });
  it("el periodo en curso no pasa de hoy y sin datos no hay bloques", () => {
    const r = calcularResumen({ ...base, sesiones: [], entradas: [], actividades: [], comidas: [], pesos: [] }, "2026-12-09");
    expect(r.dias).toHaveLength(3);
    expect([r.gym, r.actividad, r.comida, r.peso, r.activos]).toEqual([null, null, null, null, 0]);
  });
});

describe("comparaciones", () => {
  it("peso levantado", () => {
    expect(pesoEquivalente(400)).toBeNull();
    expect(pesoEquivalente(700)).toEqual({ n: 1, cosa: "piano de cola" });
    expect(pesoEquivalente(1200)).toEqual({ n: 2, cosa: "pianos de cola" });
    expect(pesoEquivalente(12_400)).toEqual({ n: 2, cosa: "elefantes" });
    expect(pesoEquivalente(9_000)).toEqual({ n: 6, cosa: "coches" });
    expect(pesoEquivalente(400_000)).toEqual({ n: 2, cosa: "ballenas azules" });
  });
  it("desnivel y maratones", () => {
    expect(alturaEquivalente(100)).toBeNull();
    expect(alturaEquivalente(600)).toEqual({ veces: 2.4, sitio: "la Torre de Cristal" });
    expect(alturaEquivalente(9_000)).toEqual({ veces: 1, sitio: "el Everest" });
    expect(maratones(30_000)).toBeNull();
    expect(maratones(100_000)).toBe(2.3);
  });
});
