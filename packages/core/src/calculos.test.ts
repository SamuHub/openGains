import { describe, expect, it } from "vitest";
import { acumular, calcularRecords, e1rm, previoPara, recordsDeSerie, recordsVacios, totales, volumenSerie } from "./calculos";
import { duracion, numero, parsear } from "./formato";
import type { Serie } from "./tipos";
import { uuidv7 } from "./uuid";

let n = 0;
const serie = (p: Partial<Serie>): Serie => ({
  id: String(n++), sesionId: "s", bloqueId: "b", orden: n, tipo: "normal", kg: null, reps: null,
  segundos: null, metros: null, hecha: 1, hechaEn: 0, actualizado: 0, ...p,
});
const pr = { registro: "peso_reps" as const, principal: ["pecho"], secundarios: ["triceps", "deltoide_anterior"] };

describe("e1rm (Epley)", () => {
  it("aplica kg × (1 + reps/30)", () => expect(e1rm(62.5, 9)).toBeCloseTo(81.25));
  it("con 1 rep devuelve el peso", () => expect(e1rm(100, 1)).toBe(100));
  it("sin peso o sin reps es 0", () => expect(e1rm(0, 5)).toBe(0));
});

describe("volumen y totales", () => {
  it("el calentamiento y las series sin hacer no cuentan", () => {
    expect(volumenSerie(serie({ kg: 40, reps: 10, tipo: "calentamiento" }), pr)).toBe(0);
    expect(volumenSerie(serie({ kg: 60, reps: 8, hecha: 0 }), pr)).toBe(0);
    expect(volumenSerie(serie({ kg: 60, reps: 8 }), pr)).toBe(480);
  });
  it("peso corporal cuenta con el porcentaje configurado; asistencia resta", () => {
    const op = { pesoCorporal: 80, pctPesoCorporal: 1 };
    expect(volumenSerie(serie({ reps: 10 }), { registro: "reps" }, op)).toBe(800);
    expect(volumenSerie(serie({ kg: 10, reps: 5 }), { registro: "lastre" }, op)).toBe(450);
    expect(volumenSerie(serie({ kg: 30, reps: 5 }), { registro: "asistencia" }, op)).toBe(250);
    expect(volumenSerie(serie({ reps: 10 }), { registro: "reps" })).toBe(0);
  });
  it("series efectivas: 1 por principal y 0,5 por secundario", () => {
    const t = totales([{ ejercicio: pr, series: [serie({ kg: 60, reps: 8 }), serie({ kg: 60, reps: 8 }), serie({ kg: 40, reps: 10, tipo: "calentamiento" })] }]);
    expect(t.series).toBe(2);
    expect(t.reps).toBe(16);
    expect(t.volumen).toBe(960);
    expect(t.musculos).toEqual({ pecho: 2, triceps: 1, deltoide_anterior: 1 });
  });
});

describe("récords", () => {
  const previos = calcularRecords([[serie({ kg: 60, reps: 8 }), serie({ kg: 60, reps: 8 })]]);
  it("calcula los récords del historial", () => {
    expect(previos.pesoMax).toBe(60);
    expect(previos.e1rm).toBeCloseTo(76);
    expect(previos.repsPorPeso["60"]).toBe(8);
    expect(previos.volumenSesion).toBe(960);
    expect(previos.rm[5]).toBe(60);
  });
  it("detecta reps con un peso ya usado y mejor 1RM", () => {
    expect(recordsDeSerie(serie({ kg: 60, reps: 9 }), previos)).toEqual(["e1rm", "repsConPeso"]);
  });
  it("detecta peso máximo", () => {
    expect(recordsDeSerie(serie({ kg: 62.5, reps: 8 }), previos)).toContain("pesoMax");
  });
  it("no anuncia récords la primera vez ni en calentamiento", () => {
    expect(recordsDeSerie(serie({ kg: 60, reps: 8 }), recordsVacios())).toEqual([]);
    expect(recordsDeSerie(serie({ kg: 100, reps: 8, tipo: "calentamiento" }), previos)).toEqual([]);
  });
  it("acumular deja los récords listos para la serie siguiente", () => {
    const r = calcularRecords([[serie({ kg: 60, reps: 8 })]]);
    acumular(r, serie({ kg: 60, reps: 9 }));
    expect(recordsDeSerie(serie({ kg: 60, reps: 9 }), r)).toEqual([]);
  });
});

describe("valores previos", () => {
  const ant = [
    serie({ orden: 0, tipo: "calentamiento", kg: 40, reps: 10 }),
    serie({ orden: 1, kg: 60, reps: 8 }),
    serie({ orden: 2, kg: 60, reps: 7 }),
  ];
  it("empareja por posición dentro del mismo tipo", () => {
    expect(previoPara(ant, "calentamiento", 0)?.kg).toBe(40);
    expect(previoPara(ant, "normal", 0)?.reps).toBe(8);
    expect(previoPara(ant, "normal", 1)?.reps).toBe(7);
  });
  it("si hay más series que la vez anterior, repite la última", () => {
    expect(previoPara(ant, "normal", 5)?.reps).toBe(7);
  });
  it("sin historial devuelve null", () => expect(previoPara([], "normal", 0)).toBeNull());
});

describe("formato", () => {
  it("números en español", () => {
    expect(numero(62.5)).toBe("62,5");
    expect(numero(6240)).toBe("6.240");
    expect(numero(124000)).toBe("124.000");
  });
  it("duraciones", () => {
    expect(duracion(95)).toBe("1:35");
    expect(duracion(3725)).toBe("1:02:05");
  });
  it("parsea coma y punto", () => {
    expect(parsear("62,5")).toBe(62.5);
    expect(parsear("62.5")).toBe(62.5);
    expect(parsear("")).toBeNull();
  });
});

describe("uuidv7", () => {
  it("es v7 y ordenable por tiempo", () => {
    const a = uuidv7(1000), b = uuidv7(2000);
    expect(a[14]).toBe("7");
    expect(a < b).toBe(true);
  });
});
