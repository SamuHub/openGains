import { describe, expect, it } from "vitest";
import { agregar, claveDia, GRUPOS_RADAR, pesoPorGrupo, diasConEntreno, evolucion, inicioSemana, olvidados, rachaSemanas, superiorInferior, ultimaVezPorMusculo, variacion, type Entrada } from "./estadisticas";
import type { Serie, Taxonomia } from "./tipos";

let n = 0;
const serie = (p: Partial<Serie>): Serie => ({
  id: String(n++), sesionId: "s", bloqueId: "b", orden: n, tipo: "normal", kg: null, reps: null,
  segundos: null, metros: null, hecha: 1, hechaEn: 0, actualizado: 0, ...p,
});
const tax: Taxonomia = {
  musculos: {
    pecho: { nombre: "Pecho", regiones: [], zona: "torso_sup", patron: "empuje" },
    triceps: { nombre: "Tríceps", regiones: [], zona: "brazos", patron: "empuje" },
    dorsal: { nombre: "Dorsal", regiones: [], zona: "torso_sup", patron: "tirón" },
    cuadriceps: { nombre: "Cuádriceps", regiones: [], zona: "tren_inf", patron: "pierna" },
    isquiotibiales: { nombre: "Isquios", regiones: [], zona: "tren_inf", patron: "pierna" },
  },
  materiales: [],
};
const fecha = (s: string) => new Date(s).getTime();
const banca = { id: "banca", registro: "peso_reps" as const, principal: ["pecho"], secundarios: ["triceps"], tipo: "fuerza" as const };
const remo = { id: "remo", registro: "peso_reps" as const, principal: ["dorsal"], secundarios: [], tipo: "fuerza" as const };
const estira = { id: "isq", registro: "tiempo" as const, principal: ["isquiotibiales"], secundarios: [], tipo: "movilidad" as const };

describe("agregar", () => {
  const entradas: Entrada[] = [
    { sesionId: "a", fecha: fecha("2026-11-24T18:00"), ejercicio: banca, series: [serie({ kg: 60, reps: 8 }), serie({ kg: 60, reps: 8 }), serie({ kg: 40, reps: 10, tipo: "calentamiento" })] },
    { sesionId: "a", fecha: fecha("2026-11-24T18:00"), ejercicio: remo, series: [serie({ kg: 50, reps: 10 })] },
    { sesionId: "b", fecha: fecha("2026-11-26T18:00"), ejercicio: estira, series: [serie({ segundos: 45 })] },
  ];
  const a = agregar(entradas, tax);
  it("totales sin calentamiento", () => {
    expect(a.sesiones).toBe(2);
    expect(a.series).toBe(4);
    expect(a.volumen).toBe(1460);
    expect(a.segundos).toBe(45);
  });
  it("series efectivas por músculo, sin los de movilidad de antes", () => {
    expect(a.musculos).toEqual({ pecho: 2, triceps: 1, dorsal: 1 });
  });
  it("detalle por músculo con sus ejercicios", () => {
    expect(a.detalle.pecho).toEqual({ series: 2, volumen: 960, ejercicios: { banca: 2 } });
  });
  it("empuje/tirón y superior/inferior", () => {
    expect(a.patrones).toEqual({ empuje: 3, "tirón": 1 });
    expect(superiorInferior(a.zonas)).toEqual({ superior: 4, inferior: 0 });
  });
});

describe("radar por grupos", () => {
  it("cada serie cuenta una vez por grupo: 1 con un principal, 0,5 con solo secundarios", () => {
    expect(pesoPorGrupo(["cuadriceps", "gluteo"], ["aductores", "lumbar"])).toEqual({ piernas: 1, espalda: 0.5 });
    expect(pesoPorGrupo(["pecho"], ["triceps", "deltoide_anterior"])).toEqual({ pecho: 1, brazos: 0.5, hombros: 0.5 });
    expect(pesoPorGrupo(["lumbar"], ["dorsal"])).toEqual({ espalda: 1 });
    expect(pesoPorGrupo(["cuello"], [])).toEqual({});
  });
  it("agregar suma los grupos sin calentamiento ni movilidad", () => {
    const a = agregar([
      { sesionId: "a", fecha: 0, ejercicio: banca, series: [serie({ kg: 60, reps: 8 }), serie({ kg: 60, reps: 8 }), serie({ kg: 40, reps: 10, tipo: "calentamiento" })] },
      { sesionId: "a", fecha: 0, ejercicio: remo, series: [serie({ kg: 50, reps: 10 })] },
      { sesionId: "a", fecha: 0, ejercicio: estira, series: [serie({ segundos: 45 })] },
    ], tax);
    expect(a.grupos).toEqual({ pecho: 2, brazos: 1, espalda: 1 });
  });
  it("las series por lados cuentan media en el grupo", () => {
    const zancada = { id: "z", registro: "peso_reps" as const, principal: ["cuadriceps", "gluteo"], secundarios: [], tipo: "fuerza" as const };
    const a = agregar([{ sesionId: "a", fecha: 0, ejercicio: zancada, series: [serie({ kg: 20, reps: 10, lado: "izq" }), serie({ kg: 20, reps: 10, lado: "der" })] }], tax);
    expect(a.grupos).toEqual({ piernas: 1 });
  });
  it("todos los músculos de la taxonomía salvo el cuello tienen grupo, y solo uno", () => {
    const todos = GRUPOS_RADAR.flatMap((g) => [...g.musculos]);
    expect(new Set(todos).size).toBe(todos.length);
    expect(todos.length).toBe(24);
  });
});

describe("calendario", () => {
  it("la semana empieza el lunes", () => {
    expect(claveDia(inicioSemana(fecha("2026-12-03T10:00")))).toBe("2026-11-30");
    expect(claveDia(inicioSemana(fecha("2026-11-30T00:30")))).toBe("2026-11-30");
    expect(claveDia(inicioSemana(fecha("2026-12-06T23:30")))).toBe("2026-11-30");
  });
  it("días distintos con entreno", () => {
    const f = [fecha("2026-12-01T08:00"), fecha("2026-12-01T19:00"), fecha("2026-12-02T08:00")];
    expect(diasConEntreno(f, fecha("2026-11-30"), fecha("2026-12-07"))).toBe(2);
  });
  it("racha: la semana en curso no rompe si aún no se cumple", () => {
    const f = ["2026-11-17", "2026-11-19", "2026-11-24", "2026-11-26", "2026-12-01"].map((d) => fecha(d + "T18:00"));
    expect(rachaSemanas(f, 2, fecha("2026-12-02T12:00"))).toBe(2);
    expect(rachaSemanas([...f, fecha("2026-12-02T18:00")], 2, fecha("2026-12-02T20:00"))).toBe(3);
    expect(rachaSemanas(f, 3, fecha("2026-12-02T12:00"))).toBe(0);
  });
});

describe("olvidados y evolución", () => {
  it("músculos sin trabajar desde hace días", () => {
    const ahora = fecha("2026-12-01T12:00");
    const u = ultimaVezPorMusculo([
      { sesionId: "a", fecha: fecha("2026-11-20T12:00"), ejercicio: banca, series: [serie({ kg: 60, reps: 8 })] },
      { sesionId: "b", fecha: fecha("2026-11-29T12:00"), ejercicio: remo, series: [serie({ kg: 50, reps: 8 })] },
      { sesionId: "c", fecha: fecha("2026-08-01T12:00"), ejercicio: { ...remo, principal: ["cuadriceps"] }, series: [serie({ kg: 50, reps: 8 })] },
    ]);
    expect(olvidados(u, ahora)).toEqual([["pecho", 11]]);
  });
  it("evolución por sesión: mejor 1RM, peso máximo y volumen", () => {
    const e = evolucion([
      { fecha: 2, series: [serie({ kg: 62.5, reps: 8 })] },
      { fecha: 1, series: [serie({ kg: 60, reps: 8 }), serie({ kg: 60, reps: 6 }), serie({ kg: 80, reps: 1, hecha: 0 })] },
    ]);
    expect(e.map((p) => p.fecha)).toEqual([1, 2]);
    expect(e[0]).toMatchObject({ pesoMax: 60, volumen: 840, reps: 14 });
    expect(e[0]!.e1rm).toBeCloseTo(76);
  });
  it("variación entre periodos", () => {
    expect(variacion(110, 100)).toBeCloseTo(0.1);
    expect(variacion(5, 0)).toBeNull();
  });
});

describe("lados", () => {
  it("izquierda y derecha suman una serie efectiva, el volumen cuenta entero", () => {
    const zancada = { id: "z", registro: "peso_reps" as const, principal: ["cuadriceps"], secundarios: ["isquiotibiales"], tipo: "fuerza" as const };
    const a = agregar([{ sesionId: "a", fecha: 0, ejercicio: zancada, series: [serie({ kg: 20, reps: 10, lado: "izq" }), serie({ kg: 20, reps: 10, lado: "der" })] }], tax);
    expect(a.series).toBe(1);
    expect(a.musculos).toEqual({ cuadriceps: 1, isquiotibiales: 0.5 });
    expect(a.volumen).toBe(400);
    expect(a.detalle.isquiotibiales!.volumen).toBe(200);
  });
});
