import "fake-indexeddb/auto";
import { type Bloque, calcularRecords, type Serie, type Sesion } from "@opengains/core";
import { beforeEach, describe, expect, it } from "vitest";
import { historialEjercicio, seriesAnteriores } from "./acciones";
import { corregirPesos } from "./correccion";
import { db } from "./db";
import { crearRutina, obtenerRutina } from "./rutinas";

const BANCA = { id: "banca", registro: "peso_reps" as const };
const BARRA = { modo: "sumar" as const, kg: 20 };
const sesion = (id: string, perfilId: string, inicio: number): Sesion =>
  ({ id, perfilId, nombre: id, inicio, fin: inicio + 1, estado: "terminada", actualizado: 1 });
const bloque = (id: string, perfilId: string, sesionId: string, fecha: number, ejercicioId = "banca"): Bloque =>
  ({ id, perfilId, sesionId, ejercicioId, orden: 0, fecha, descanso: null, actualizado: 1 });
const serie = (id: string, bloqueId: string, sesionId: string, kg: number, mas: Partial<Serie> = {}): Serie =>
  ({ id, bloqueId, sesionId, orden: 0, tipo: "normal", kg, reps: 8, segundos: null, metros: null, hecha: 1, hechaEn: 1, actualizado: 1, ...mas });
const kilos = async (...ids: string[]) => (await db.series.bulkGet(ids)).map((s) => s!.kg);
const objetivo = { series: 3, repsMin: 8, repsMax: 10, segundos: null, descanso: null };

let rutina = "";
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.sesiones.bulkAdd([sesion("lunes", "ana", 10), sesion("jueves", "ana", 20), sesion("jueves-luis", "luis", 20)]);
  await db.bloques.bulkAdd([bloque("b1", "ana", "lunes", 10), bloque("b2", "ana", "jueves", 20), bloque("b3", "luis", "jueves-luis", 20), bloque("b4", "ana", "lunes", 10, "remo")]);
  await db.series.bulkAdd([serie("s1", "b1", "lunes", 40), serie("s2", "b2", "jueves", 42.5), serie("s3", "b3", "jueves-luis", 40), serie("s4", "b4", "lunes", 40),
    serie("quitada", "b1", "lunes", 40, { borrado: 1 })]);
  rutina = await crearRutina("ana", { ejercicios: [{ ejercicioId: "banca", kg: 40, ...objetivo }, { ejercicioId: "remo", kg: 40, ...objetivo }] });
});

describe("corregirPesos", () => {
  it("corrige el ejercicio en sus entrenos y en la rutina, y con ello récords y «Anterior»", async () => {
    await corregirPesos("ana", BANCA, ["lunes", "jueves"], BARRA, true);
    expect(await kilos("s1", "s2")).toEqual([60, 62.5]);
    expect(await kilos("s3", "s4", "quitada")).toEqual([40, 40, 40]); // la otra persona, otro ejercicio y lo borrado
    expect((await obtenerRutina(rutina))!.ejercicios.map((e) => e.kg)).toEqual([60, 40]);
    expect(calcularRecords((await historialEjercicio("ana", "banca")).map((h) => h.series)).pesoMax).toBe(62.5);
    expect((await seriesAnteriores("ana", "banca", 30))[0]!.kg).toBe(62.5);
    expect((await db.series.get("s1"))!.actualizado).toBeGreaterThan(1); // para que se sincronice
    expect((await db.series.get("s4"))!.actualizado).toBe(1);
  });

  it("solo los entrenos elegidos, y la rutina solo si se pide", async () => {
    await corregirPesos("ana", BANCA, ["lunes"], BARRA, false);
    expect(await kilos("s1", "s2")).toEqual([60, 42.5]);
    expect((await obtenerRutina(rutina))!.ejercicios[0]!.kg).toBe(40);
  });

  it("se deshace sin pisar lo cambiado después", async () => {
    const deshacer = await corregirPesos("ana", BANCA, ["lunes", "jueves"], BARRA, true);
    await db.series.update("s2", { kg: 70 });
    await deshacer();
    expect(await kilos("s1", "s2")).toEqual([40, 70]);
    expect((await obtenerRutina(rutina))!.ejercicios[0]!.kg).toBe(40);
  });
});
