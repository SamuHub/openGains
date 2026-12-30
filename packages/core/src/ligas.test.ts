import { describe, expect, it } from "vitest";
import {
  ascensoLiga, caminosLiga, cortesLiga, escaleraLiga, estadoLiga, type IndiceLigas, ligasPorGrupo, type MedidaLiga, nombreRango, rangoDe, type Sexo, valorLiga,
} from "./ligas";
import crudo from "./ligas.casos.json";

const datos = crudo as unknown as IndiceLigas & { casos: [string, Sexo, number, number, number, number, number][] };
const serie = (o: Partial<Parameters<typeof valorLiga>[1]>) => ({ kg: null, reps: null, segundos: null, tipo: "normal", hecha: 1, ...o }) as Parameters<typeof valorLiga>[1];
const DIA = 86_400_000, HOY = 400 * DIA;
const yo = { sexo: "male" as const, pesoCorporal: 75 };
const banca: MedidaLiga = { u: "kg", nivel: "medida", ancla: "bench_press" };
const anclas: IndiceLigas["anclas"] = { bench_press: { male: { pc: [70, 80], p: [[40, 60, 80, 100, 120, 140], [60, 80, 100, 120, 140, 160]] }, female: { pc: [60], p: [[20, 30, 40, 50, 60, 70]] } } };
const estado = (sesiones: [number, ReturnType<typeof serie>[]][], m = banca, material = "Barra") =>
  estadoLiga(m, anclas, yo, sesiones.map(([dias, series]) => ({ fecha: HOY - dias * DIA, series })), HOY, material);

describe("ligas", () => {
  it("da lo mismo que el pipeline en todas las formas de medir", () => {
    const mal = datos.casos.filter(([id, sexo, pesoCorporal, kg, reps, segundos, rango]) => {
      const m = datos.ejercicios[id]!;
      return rangoDe(cortesLiga(m, datos.anclas, { sexo, pesoCorporal })!, valorLiga(m, serie({ kg, reps, segundos }), pesoCorporal)) !== rango;
    });
    expect(datos.casos.length).toBeGreaterThan(1000);
    expect(mal).toEqual([]);
  });

  it("interpola el corte según el peso corporal y no sale de la tabla", () => {
    expect(cortesLiga(banca, anclas, yo)).toEqual([50, 70, 90, 110, 130, 150]);
    expect(cortesLiga(banca, anclas, { sexo: "male", pesoCorporal: 50 })![0]).toBe(40);
    expect(cortesLiga(banca, anclas, { sexo: "female", pesoCorporal: 120 })![5]).toBe(70);
  });

  it("parte cada liga en tercios y nombra los rangos", () => {
    const c = [50, 70, 90, 110, 130, 150];
    expect([10, 34, 42, 50, 57, 64, 90, 150, 300].map((v) => nombreRango(rangoDe(c, v)!)))
      .toEqual(["Hierro III", "Hierro II", "Hierro I", "Bronce III", "Bronce II", "Bronce I", "Oro III", "Espartano", "Espartano"]);
    expect(rangoDe(c, 0)).toBeNull();
  });

  it("con kilos cuenta hasta 12 repeticiones, y con el peso del cuerpo todas", () => {
    expect(valorLiga(banca, serie({ kg: 50, reps: 24 }), 75)).toBeCloseTo(70);
    expect(valorLiga(banca, serie({ kg: 50, reps: 1 }), 75)).toBe(50);
    expect(valorLiga({ u: "reps", nivel: "estimada", ancla: "x", mult: 0, fr: 1 }, serie({ reps: 30 }), 75)).toBe(150);
    expect(valorLiga(banca, serie({ kg: 50, reps: 5, tipo: "calentamiento" }), 75)).toBe(0);
    expect(valorLiga(banca, serie({ kg: 50, reps: 5, hecha: 0 }), 75)).toBe(0);
  });

  it("usa la mejor serie de 12 semanas, y guarda la más alta", () => {
    const e = estado([[200, [serie({ kg: 100, reps: 1 })]], [10, [serie({ kg: 70, reps: 1 }), serie({ kg: 60, reps: 1 })]]])!;
    expect(nombreRango(e.actual!.rango)).toBe("Plata III");
    expect(nombreRango(e.maxima.rango)).toBe("Oro II");
    const pausa = estado([[85, [serie({ kg: 100, reps: 1 })]]])!;
    expect(pausa.actual).toBeNull();
    expect(pausa.falta).toBeNull();
    expect(estado([[3, [serie({})]]])).toBeNull();
  });

  it("dice lo que falta en saltos de peso que existen, y hacerlo sube de verdad", () => {
    const e = estado([[1, [serie({ kg: 70, reps: 1 })]]])!;
    expect(e.falta).toEqual({ cantidad: 7.5, unidad: "kg", rango: 7 });
    expect(estado([[1, [serie({ kg: 77.5, reps: 1 })]]])!.actual!.rango).toBe(7);
    expect(estado([[1, [serie({ kg: 200, reps: 1 })]]])!.falta).toBeNull();
    // Dominadas: sin lastre faltan repeticiones, con lastre kilos y con ayuda quitarla.
    const dominada: MedidaLiga = { u: "kg", nivel: "medida", ancla: "bench_press", fr: 1 };
    expect(estado([[1, [serie({ reps: 5 })]]], dominada)!.falta).toEqual({ cantidad: 1, unidad: "reps", rango: 9 });
    expect(estado([[1, [serie({ kg: 5, reps: 5 })]]], dominada)!.falta!.unidad).toBe("kg");
    expect(estado([[1, [serie({ kg: 30, reps: 5 })]]], { ...dominada, mult: -1 })!.falta!.unidad).toBe("ayuda");
    // Escalas de pocas repeticiones: dos rangos pueden empezar en la misma.
    const palanca: MedidaLiga = { u: "reps", nivel: "aproximada", esc: [[1, 1, 2, 4, 7, 14], [1, 1, 1, 2, 3, 6]] };
    expect(estado([[1, [serie({ reps: 1 })]]], palanca)!.falta).toEqual({ cantidad: 1, unidad: "reps", rango: 9 });
  });

  it("lo que falta siempre lleva al rango que dice, en todos los casos", () => {
    for (const [id, sexo, pesoCorporal, kg, reps, segundos] of datos.casos) {
      const m = datos.ejercicios[id]!, p = { sexo, pesoCorporal }, s = serie({ kg, reps, segundos });
      const f = estadoLiga(m, datos.anclas, p, [{ fecha: HOY, series: [s] }], HOY, "Barra")?.falta;
      if (!f) continue;
      const d = { kg: { kg: kg + f.cantidad }, ayuda: { kg: kg - f.cantidad }, reps: { reps: reps + f.cantidad }, s: { segundos: segundos + f.cantidad } }[f.unidad];
      expect(rangoDe(cortesLiga(m, datos.anclas, p)!, valorLiga(m, { ...s, ...d }, pesoCorporal)), id).toBe(f.rango);
    }
  });

  it("da varias series para llegar, con las repeticiones justas", () => {
    const caminos = (kg: number | null, reps: number, m = banca, material = "Barra") => {
      const { actual, falta } = estado([[1, [serie({ kg, reps })]]], m, material)!;
      return caminosLiga(m, anclas, yo, actual!.serie, falta!, material).map((c) => `${c.serie.kg ?? 0}x${c.serie.reps}${c.directo ? "*" : ""}`);
    };
    // Plata III a Plata II (76,67): se da la directa, la de ahora (60) y otras con repeticiones que se notan distintas.
    expect(caminos(60, 5)).toEqual(["60x9", "62.5x7", "67.5x5*", "70x3", "77.5x1"]);
    expect(caminos(50, 20).every((x) => Number(x.split("x")[1]!.replace("*", "")) <= 12)).toBe(true); // las de más no suman
    // Dominadas: sin lastre, más repeticiones o ponerse lastre. Sin peso que cambiar, un solo camino.
    const dominada: MedidaLiga = { u: "kg", nivel: "medida", ancla: "bench_press", fr: 1 };
    expect(caminos(null, 5, dominada)[0]).toBe("0x6*");
    expect(caminos(null, 5, dominada).length).toBeGreaterThan(1);
    expect(caminos(null, 5, { ...dominada, mult: 0 })).toEqual(["0x6*"]);
  });

  it("todos los caminos llegan al rango y ninguno pide de más, en todos los casos", () => {
    let conOpciones = 0;
    for (const [id, sexo, pesoCorporal, kg, reps, segundos] of datos.casos) for (const material of ["Barra", "Mancuernas"]) {
      const m = datos.ejercicios[id]!, p = { sexo, pesoCorporal }, s = serie({ kg, reps, segundos });
      const f = estadoLiga(m, datos.anclas, p, [{ fecha: HOY, series: [s] }], HOY, material)?.falta;
      if (!f) continue;
      const cortes = cortesLiga(m, datos.anclas, p)!, rango = (x: typeof s) => rangoDe(cortes, valorLiga(m, x, pesoCorporal)) ?? -1;
      const caminos = caminosLiga(m, datos.anclas, p, s, f, material);
      expect(caminos.filter((c) => c.directo), id).toHaveLength(1);
      expect(caminos.length, id).toBeLessThanOrEqual(5);
      if (caminos.length > 1) conOpciones++;
      caminos.forEach(({ serie: x, directo }, i) => {
        expect(rango(x), id).toBeGreaterThanOrEqual(f.rango);
        if (!directo && x.reps! > 1) expect(rango({ ...x, reps: x.reps! - 1 }), id).toBeLessThan(f.rango);
        if (i) expect(x.reps!, id).toBeLessThan(caminos[i - 1]!.serie.reps!); // más peso, menos repeticiones
      });
    }
    expect(conOpciones).toBeGreaterThan(500);
  });

  it("da la escalera de lo que hay que apuntar", () => {
    expect(escaleraLiga(banca, anclas, yo, 1)!.map((x) => x.valor)).toEqual([50, 70, 90, 110, 130, 150]);
    expect(escaleraLiga(banca, anclas, yo, 12)![0]).toEqual({ valor: 36, unidad: "kg" });
    expect(escaleraLiga({ ...banca, mult: 2 }, anclas, yo, 1)![0]!.valor).toBe(25);
  });

  it("con ayuda, las ligas que ya la dejan atrás se dicen en repeticiones", () => {
    const m: MedidaLiga = { u: "kg", nivel: "estimada", ancla: "bench_press", fr: 1, mult: -1 };
    expect(escaleraLiga(m, anclas, yo, 1)!.slice(0, 3)).toEqual([{ valor: 25, unidad: "ayuda" }, { valor: 5, unidad: "ayuda" }, { valor: 6, unidad: "reps" }]);
  });

  it("no pide nada que no se pueda apuntar", () => {
    const con = (corte: number, mult: number) => ({ m: { u: "kg", nivel: "medida", ancla: "x", fr: 1, mult } as MedidaLiga,
      a: { x: { male: { pc: [75], p: [[corte, 200, 300, 400, 500, 600]] }, female: { pc: [75], p: [[1, 2, 3, 4, 5, 6]] } } } });
    // Una dominada vale justo tu peso: para un corte algo por encima hacen falta dos.
    const { m, a } = con(76, 1);
    expect(escaleraLiga(m, a, yo, 8)![0]).toEqual({ valor: 2, unidad: "reps" });
    expect(rangoDe(cortesLiga(m, a, yo)!, valorLiga(m, serie({ reps: 2 }), 75))).toBe(3);
    // Quitar los últimos 5 kg de ayuda sería apuntar 0 kg: se piden repeticiones.
    const asistida = con(75, -1);
    const falta = estadoLiga(asistida.m, asistida.a, yo, [{ fecha: HOY, series: [serie({ kg: 5, reps: 1 })] }], HOY, "Máquina de palanca")!.falta!;
    expect(falta.unidad).toBe("reps");
  });

  it("sube del todo al cambiar de liga y con un aviso en lo demás", () => {
    const sube = (dias: number | null, antes: number, hoy: number[], kg: number) => ascensoLiga(banca, anclas, yo,
      dias === null ? [] : [{ fecha: HOY - dias * DIA, series: [serie({ kg: antes, reps: 1 })] }], hoy.map((k) => serie({ kg: k, reps: 1 })), serie({ kg, reps: 1 }), HOY);
    expect(sube(7, 85, [], 90)).toEqual({ de: 8, a: 9, completo: true });
    expect(sube(7, 70, [], 77.5)).toEqual({ de: 6, a: 7, completo: false });
    expect(sube(7, 85, [90], 92.5)).toBeNull();
    expect(sube(7, 85, [], 80)).toBeNull();
    // Primera vez con el ejercicio, o de vuelta tras la pausa: también al pasar de liga con la segunda serie.
    expect(sube(null, 0, [], 90)).toEqual({ de: null, a: 9, completo: false });
    expect(sube(90, 85, [70], 90)).toEqual({ de: 6, a: 9, completo: false });
    expect(ascensoLiga(banca, anclas, yo, [], [], serie({ kg: 90, reps: 1, tipo: "calentamiento" }), HOY)).toBeNull();
    expect(ascensoLiga(undefined, anclas, yo, [], [], serie({ kg: 90, reps: 1 }), HOY)).toBeNull();
  });

  it("la liga de un grupo es la de sus tres mejores, y pesan más las medidas", () => {
    const e = (rango: number, nivel: "medida" | "estimada" | "aproximada", ...principal: string[]) => ({ rango, nivel, principal });
    const r = ligasPorGrupo([e(12, "medida", "pecho"), e(8, "aproximada", "pecho"), e(8, "aproximada", "pecho"), e(0, "aproximada", "pecho"), e(6, "medida", "dorsal")]);
    expect(r.grupos).toEqual({ pecho: 10, espalda: 6 });
    expect(r.general).toBe(8);
    expect(ligasPorGrupo([])).toEqual({ general: null, grupos: {} });
  });
});
