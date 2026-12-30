import { describe, expect, it } from "vitest";
import { gastoDia } from "./energia";
import { gastoAndar, pasosPorDia, totalesPorDia, ZANCADA_M } from "./pasos";
import type { MuestraLeida } from "./salud";

// Horas locales: las pruebas no dependen de la zona horaria de la máquina.
const t = (hora: string, dia = "2026-12-12") => new Date(`${dia}T${hora}:00`).getTime();
const m = (tipo: MuestraLeida["tipo"], valor: number, desde: string, hasta: string, fuente = "iphone", dia = "2026-12-12"): MuestraLeida =>
  ({ tipo, valor, inicio: t(desde, dia), fin: t(hasta, dia), fuente, diario: false });
const diario = (tipo: MuestraLeida["tipo"], valor: number, dia: string): MuestraLeida =>
  ({ tipo, valor, inicio: t("00:00", dia), fin: new Date(`${dia}T23:59:59.999`).getTime() + 1, fuente: "Apple Health", diario: true });
const HOY = "2026-12-12";

describe("pasos de Salud", () => {
  it("suma los pasos y la distancia del día", () => {
    const r = pasosPorDia([m("pasos", 1000, "09:00", "09:20"), m("pasos", 500, "18:00", "18:10"), m("metros", 1100, "09:00", "09:20")], [], [HOY]);
    expect(r).toEqual([{ dia: HOY, pasos: 1500, metros: 1100, metrosAndados: 1100 }]);
  });

  it("un día sin datos no sale", () => {
    expect(pasosPorDia([m("pasos", 1000, "09:00", "09:20")], [], ["2026-12-11", HOY]).map((d) => d.dia)).toEqual([HOY]);
  });

  it("en cada hora vale un solo origen: el que más contó", () => {
    const r = pasosPorDia([
      m("pasos", 1000, "09:00", "09:30", "iphone"), m("pasos", 1200, "09:00", "09:30", "reloj"),
      m("pasos", 300, "10:00", "10:30", "iphone"),
    ], [], [HOY]);
    expect(r[0]!.pasos).toBe(1500);
  });

  it("reparte entre horas y días una muestra que los cruza", () => {
    const cruza = { ...m("pasos", 600, "23:40", "23:40"), fin: t("00:20", "2026-12-13") };
    expect(pasosPorDia([cruza], [], [HOY, "2026-12-13"]).map((d) => d.pasos)).toEqual([300, 300]);
    // 22:30 a 23:30: media hora en cada hora, y en la de las 23 la muestra de otro origen cuenta menos.
    const r = pasosPorDia([m("pasos", 800, "22:30", "23:30"), m("pasos", 100, "23:00", "23:10", "reloj")], [], [HOY]);
    expect(r[0]!.pasos).toBe(800);
  });

  it("no cuenta como andado lo que cae dentro de una actividad registrada", () => {
    // Carrera de 9:00 a 9:30 con 5 km: sus metros ya tienen su gasto.
    const carrera = { inicio: t("09:00"), fin: t("09:30"), distancia: 5000 };
    const r = pasosPorDia([m("metros", 6000, "09:00", "10:00"), m("metros", 800, "18:00", "18:10"), m("pasos", 9000, "09:00", "10:00")], [carrera], [HOY]);
    expect(r[0]).toMatchObject({ pasos: 9000, metros: 6800 });
    expect(r[0]!.metrosAndados).toBeCloseTo(3000 + 800);
  });

  it("actividades solapadas no restan dos veces", () => {
    const a = { inicio: t("09:00"), fin: t("09:40"), distancia: 0 }, b = { inicio: t("09:20"), fin: t("10:00"), distancia: 0 };
    const r = pasosPorDia([m("metros", 1000, "09:00", "10:00"), m("metros", 500, "11:00", "11:10")], [a, b], [HOY]);
    expect(r[0]!.metrosAndados).toBeCloseTo(500);
  });

  it("sin distancia, usa los pasos con la zancada media", () => {
    const r = pasosPorDia([m("pasos", 4000, "12:00", "13:00")], [], [HOY]);
    expect(r[0]).toMatchObject({ pasos: 4000, metros: 0 });
    expect(r[0]!.metrosAndados).toBeCloseTo(4000 * ZANCADA_M);
  });

  it("con solo el resumen diario, le resta la distancia de las actividades del día", () => {
    const dia = "2026-11-20";
    const r = pasosPorDia([diario("pasos", 12000, dia), diario("metros", 9000, dia)], [{ inicio: t("08:00", dia), fin: t("08:30", dia), distancia: 5000 }], [dia]);
    expect(r).toEqual([{ dia, pasos: 12000, metros: 9000, metrosAndados: 4000 }]);
  });

  it("si el resumen diario cuenta más que las muestras sueltas, la diferencia es andado", () => {
    const r = pasosPorDia([diario("metros", 3000, HOY), m("metros", 1000, "09:00", "09:30")], [{ inicio: t("09:00"), fin: t("09:30"), distancia: 1000 }], [HOY]);
    expect(r[0]!.metros).toBe(3000);
    expect(r[0]!.metrosAndados).toBeCloseTo(2000);
  });

  it("el gasto de andar es 0,5 kcal por kg y km, y sustituye a la vida diaria fija", () => {
    expect(gastoAndar(6000, 70)).toBeCloseTo(210);
    expect(gastoAndar(0, 70)).toBe(0);
    expect(gastoAndar(6000, 0)).toBe(0);
    const sin = gastoDia({ basal: 1600 }), con = gastoDia({ basal: 1600, andar: 210 });
    expect(sin.andar).toBeNull();
    expect(sin.vidaDiaria).toBeCloseTo(320);
    expect(sin.total).toBeCloseTo(1920);
    expect(con.vidaDiaria).toBeCloseTo(160);
    expect(con.total).toBeCloseTo(1600 + 160 + 210);
  });

  it("los totales por día (los de la API) usan las mismas reglas, con pisos y sin restar actividades", () => {
    const muestras = [
      m("pasos", 1000, "09:00", "09:30", "iphone"), m("pasos", 1200, "09:00", "09:30", "reloj"), m("pasos", 300, "18:00", "18:10"),
      m("metros", 900, "09:00", "09:30"), m("pisos", 2, "09:00", "09:30"), m("pisos", 3, "18:00", "18:10"),
      diario("pasos", 9000, "2026-12-11"), m("pasos", 50, "10:00", "10:10", "iphone", "2026-12-11"),
    ];
    expect(totalesPorDia(muestras)).toEqual([
      { dia: "2026-12-11", pasos: 9000, metros: 0, pisos: null },
      { dia: HOY, pasos: 1500, metros: 900, pisos: 5 },
    ]);
    // Coinciden con pasosPorDia en los pasos y la distancia.
    expect(pasosPorDia(muestras, [], ["2026-12-11", HOY]).map((d) => [d.pasos, d.metros])).toEqual([[9000, 0], [1500, 900]]);
    expect(totalesPorDia([])).toEqual([]);
  });
});
