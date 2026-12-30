import "fake-indexeddb/auto";
import type { Bloque, Serie, Sesion } from "@opengains/core";
import { beforeEach, describe, expect, it } from "vitest";
import { historialEjercicio } from "./acciones";
import { db } from "./db";
import { crearRutina, obtenerRutina } from "./rutinas";
import { pasarSeries } from "./traspaso";

const sesion = (id: string, perfilId: string, inicio: number): Sesion =>
  ({ id, perfilId, nombre: id, inicio, fin: inicio + 1, estado: "terminada", actualizado: 1 });
const bloque = (id: string, perfilId: string, sesionId: string, fecha: number, tarjeta: string | null = null): Bloque =>
  ({ id, perfilId, sesionId, ejercicioId: "viejo", orden: 0, fecha, descanso: null, tarjeta, actualizado: 1 });
const serie = (bloqueId: string, sesionId: string): Serie =>
  ({ id: `s-${bloqueId}`, bloqueId, sesionId, orden: 0, tipo: "normal", kg: 60, reps: 8, segundos: null, metros: null, hecha: 1, hechaEn: 1, actualizado: 1 });
const cuantos = async (perfil: string, ej: string) => (await historialEjercicio(perfil, ej)).length;
const objetivo = { series: 3, repsMin: 8, repsMax: 10, kg: 60, segundos: null, descanso: null };

let rutina = "";
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.sesiones.bulkAdd([sesion("lunes", "ana", 10), sesion("jueves", "ana", 20), sesion("jueves-luis", "luis", 20)]);
  // El jueves entrenan juntos: la tarjeta lleva el id del bloque de Ana.
  await db.bloques.bulkAdd([bloque("b1", "ana", "lunes", 10), bloque("b2", "ana", "jueves", 20, "b2"), bloque("b3", "luis", "jueves-luis", 20, "b2")]);
  await db.series.bulkAdd([serie("b1", "lunes"), serie("b2", "jueves"), serie("b3", "jueves-luis")]);
  rutina = await crearRutina("ana", { ejercicios: [{ ejercicioId: "viejo", ...objetivo }] });
});

describe("pasarSeries", () => {
  it("pasa el historial y la rutina, sin tocar lo de la pareja, y se deshace", async () => {
    const deshacer = await pasarSeries("ana", "viejo", "nuevo", ["lunes", "jueves"], true);
    expect([await cuantos("ana", "viejo"), await cuantos("ana", "nuevo"), await cuantos("luis", "viejo")]).toEqual([0, 2, 1]);
    expect((await obtenerRutina(rutina))!.ejercicios).toEqual([{ ejercicioId: "nuevo", ...objetivo }]);
    const [suyo, otro] = await db.bloques.bulkGet(["b2", "b3"]);
    expect(suyo!.tarjeta).not.toBe(otro!.tarjeta);
    expect(suyo!.actualizado).toBeGreaterThan(1); // para que se sincronice

    await deshacer();
    expect([await cuantos("ana", "viejo"), await cuantos("ana", "nuevo")]).toEqual([2, 0]);
    expect((await obtenerRutina(rutina))!.ejercicios[0]!.ejercicioId).toBe("viejo");
    expect((await db.bloques.get("b2"))!.tarjeta).toBe("b2");
  });

  it("solo los entrenos elegidos, y la rutina solo si se pide", async () => {
    await pasarSeries("ana", "viejo", "nuevo", ["lunes"], false);
    expect([await cuantos("ana", "viejo"), await cuantos("ana", "nuevo")]).toEqual([1, 1]);
    expect((await obtenerRutina(rutina))!.ejercicios[0]!.ejercicioId).toBe("viejo");
  });

  it("al deshacer no arrastra lo que el otro ejercicio ya tenía", async () => {
    await db.bloques.update("b1", { ejercicioId: "nuevo" });
    const deshacer = await pasarSeries("ana", "viejo", "nuevo", ["jueves"], false);
    expect(await cuantos("ana", "nuevo")).toBe(2);
    await deshacer();
    expect([await cuantos("ana", "viejo"), await cuantos("ana", "nuevo")]).toEqual([1, 1]);
  });
});
