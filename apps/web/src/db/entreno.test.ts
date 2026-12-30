import "fake-indexeddb/auto";
import type { Bloque, Serie, Sesion } from "@opengains/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cargarSesion, prefDe } from "./acciones";
import { ajustesPorDefecto, db } from "./db";
import {
  ajustarDescanso, anadirCara, anadirEjercicios, anadirPareja, anadirSerie, apuntarNotaEjercicio, cambiarPorLados, cerrarCorreccion, desmarcarSerie, editarSesion, eliminarEntreno,
  empezarCrono, escribirSerie, fijarDescanso, marcarSerie, moverEjercicio, quitarEjercicio, quitarPareja, quitarSerie, sustituirEjercicio, terminarCrono, terminarEntreno,
} from "./entreno";

const INICIO = 1000;
const sesion = (id: string, perfilId: string, estado: Sesion["estado"]): Sesion =>
  ({ id, perfilId, nombre: "Tarde", inicio: INICIO, fin: estado === "terminada" ? INICIO + 1 : null, estado, parejaId: "juntos", actualizado: 1 });
const bloque = (id: string, de: string, ejercicioId: string, orden: number): Bloque =>
  ({ id: `${de}-${id}`, perfilId: de, sesionId: `s-${de}`, ejercicioId, orden, fecha: INICIO, descanso: null, tarjeta: id, actualizado: 1 });
const serie = (bloqueId: string, de: string, orden: number, x: Partial<Serie> = {}): Serie =>
  ({ id: `${de}-${bloqueId}-${orden}`, bloqueId: `${de}-${bloqueId}`, sesionId: `s-${de}`, orden, tipo: "normal", kg: 60, reps: 8, segundos: null, metros: null,
    hecha: 1, hechaEn: 1, actualizado: 1, ...x });

/** Ana y Luis entrenan juntos: banca y remo, con una serie hecha cada uno en cada ejercicio. */
async function enPareja(estado: Sesion["estado"]) {
  for (const de of ["ana", "luis"]) {
    await db.sesiones.add(sesion(`s-${de}`, de, estado));
    await db.bloques.bulkAdd([bloque("banca", de, "banca", 0), bloque("remo", de, "remo", 1)]);
    await db.series.bulkAdd([serie("banca", de, 0), serie("remo", de, 0)]);
  }
}
const ejercicios = async (de: string) => (await cargarSesion(`s-${de}`))?.bloques.map((b) => b.ejercicioId) ?? null;

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });

describe("entreno en pareja en curso: los ejercicios son de los dos", () => {
  beforeEach(() => enPareja("activa"));

  it("añadir, mover y quitar llegan a las dos sesiones", async () => {
    await anadirEjercicios("s-ana", ["curl"]);
    await moverEjercicio("ana-remo", -1);
    expect(await ejercicios("ana")).toEqual(["remo", "banca", "curl"]);
    expect(await ejercicios("luis")).toEqual(["remo", "banca", "curl"]);
    await quitarEjercicio("ana-banca");
    expect(await ejercicios("ana")).toEqual(["remo", "curl"]);
    expect(await ejercicios("luis")).toEqual(["remo", "curl"]);
  });

  it("terminar guarda las dos", async () => {
    expect(await terminarEntreno("s-ana")).toBe("s-ana");
    expect((await db.sesiones.toArray()).map((s) => s.estado)).toEqual(["terminada", "terminada"]);
  });

  it("descartar borra las dos", async () => {
    await eliminarEntreno("s-ana");
    expect([await ejercicios("ana"), await ejercicios("luis")]).toEqual([null, null]);
  });
});

describe("entreno en pareja terminado: cada titular corrige solo su sesión", () => {
  beforeEach(() => enPareja("terminada"));

  it("añadir y mover no tocan la de la otra persona", async () => {
    await anadirEjercicios("s-ana", ["curl"]);
    await moverEjercicio("ana-remo", -1);
    expect(await ejercicios("ana")).toEqual(["remo", "banca", "curl"]);
    expect(await ejercicios("luis")).toEqual(["banca", "remo"]);
  });

  it("quitar y sustituir solo alcanzan al bloque propio", async () => {
    await quitarEjercicio("ana-banca");
    await sustituirEjercicio("ana-remo", { id: "remo", registro: "peso_reps" }, { id: "curl", registro: "peso_reps" });
    expect(await ejercicios("ana")).toEqual(["curl"]);
    expect(await ejercicios("luis")).toEqual(["banca", "remo"]);
  });

  it("al acabar de corregir se descarta lo propio sin marcar", async () => {
    await desmarcarSerie("ana-remo-0");
    await desmarcarSerie("luis-remo-0");
    await anadirSerie("ana-banca");
    await cerrarCorreccion("s-ana");
    expect(await ejercicios("ana")).toEqual(["banca"]);
    expect((await cargarSesion("s-ana"))!.porBloque.get("ana-banca")!.map((s) => s.id)).toEqual(["ana-banca-0"]);
    expect(await ejercicios("luis")).toEqual(["banca", "remo"]);
  });

  it("eliminar conserva la de la otra persona", async () => {
    await eliminarEntreno("s-ana");
    expect(await ejercicios("ana")).toBeNull();
    expect(await ejercicios("luis")).toEqual(["banca", "remo"]);
  });
});

/** Ana entrena sola: banca con una serie hecha y otra por hacer. */
async function sola(x: Partial<Sesion> = {}) {
  await db.sesiones.add({ ...sesion("s-ana", "ana", "activa"), parejaId: null, ...x });
  await db.bloques.add({ ...bloque("banca", "ana", "banca", 0), tarjeta: null });
  await db.series.bulkAdd([serie("banca", "ana", 0), serie("banca", "ana", 1, { kg: null, reps: null, hecha: 0, hechaEn: null })]);
}
const series = async (de = "ana", b = "banca") => (await cargarSesion(`s-${de}`))!.porBloque.get(`${de}-${b}`)!;
const datosSesion = async (id = "s-ana") => (await db.sesiones.get(id))!;

describe("series", () => {
  beforeEach(() => sola());
  afterEach(() => { vi.restoreAllMocks(); });

  it("marcar guarda lo escrito y lo sugerido, y empieza el descanso", async () => {
    await db.ajustes.add({ ...ajustesPorDefecto("ana"), descanso: 90 });
    await escribirSerie("ana-banca-1", { kg: 65 });
    const r = await marcarSerie("ana-banca-1", "peso_reps", { kg: 60, reps: 8 });
    expect(r).toMatchObject({ serie: { id: "ana-banca-1", kg: 65, reps: 8, hecha: 1 } });
    expect((await series())[1]).toMatchObject({ kg: 65, reps: 8, hecha: 1 });
    const s = await datosSesion();
    expect(s.descansoDuracion).toBe(90);
    expect(s.descansoHasta).toBeGreaterThan(Date.now());
  });

  it("manda el descanso del ejercicio sobre el de ajustes, y cero es sin descanso", async () => {
    await fijarDescanso("ana-banca", 45);
    await marcarSerie("ana-banca-1", "peso_reps", { kg: 60, reps: 8 });
    expect((await datosSesion()).descansoDuracion).toBe(45);
    expect((await prefDe("ana", "banca")).descanso).toBe(45);
    await db.sesiones.update("s-ana", { descansoHasta: null });
    await fijarDescanso("ana-banca", 0);
    await marcarSerie("ana-banca-1", "peso_reps", null);
    expect((await datosSesion()).descansoHasta).toBeNull();
  });

  it("si falta un dato lo dice y no guarda nada", async () => {
    expect(await marcarSerie("ana-banca-1", "peso_reps", { kg: 60 })).toEqual({ falta: "reps" });
    expect((await series())[1]).toMatchObject({ kg: null, hecha: 0 });
    expect((await datosSesion()).descansoHasta).toBeUndefined();
  });

  it("corregir un entreno terminado no empieza ningún descanso", async () => {
    await db.sesiones.update("s-ana", { estado: "terminada" });
    await marcarSerie("ana-banca-1", "peso_reps", { kg: 60, reps: 8 });
    expect((await datosSesion()).descansoHasta).toBeUndefined();
  });

  it("si algo falla a mitad, no se guarda nada", async () => {
    vi.spyOn(db.sesiones, "update").mockImplementation(() => { throw new Error("sin espacio"); });
    await expect(marcarSerie("ana-banca-1", "peso_reps", { kg: 60, reps: 8 })).rejects.toThrow();
    vi.restoreAllMocks();
    expect((await series())[1]).toMatchObject({ kg: null, hecha: 0 });
  });

  it("desmarcar conserva los valores", async () => {
    await desmarcarSerie("ana-banca-0");
    expect((await series())[0]).toMatchObject({ kg: 60, reps: 8, hecha: 0, hechaEn: null });
  });

  it("quitar se deshace", async () => {
    const deshacer = await quitarSerie("ana-banca-0");
    expect(await series()).toHaveLength(1);
    await deshacer();
    expect(await series()).toHaveLength(2);
  });

  it("al parar el cronómetro se apunta el tiempo y se marca", async () => {
    await empezarCrono("ana-banca-1", 30);
    expect((await datosSesion()).crono).toMatchObject({ serieId: "ana-banca-1", objetivo: 30 });
    await terminarCrono("ana-banca-1", 28, "tiempo", { segundos: 30 });
    expect((await datosSesion()).crono).toBeNull();
    expect((await series())[1]).toMatchObject({ segundos: 28, hecha: 1 });
  });

  it("por lados: cada serie es una pareja, y al volver se queda lo hecho", async () => {
    await cambiarPorLados("ana-banca", true);
    await anadirSerie("ana-banca");
    expect((await series()).map((s) => s.lado)).toEqual(["izq", "der", "izq", "der", "izq", "der"]);
    expect((await series()).map((s) => s.orden)).toEqual([0, 1, 2, 3, 4, 5]);
    await cambiarPorLados("ana-banca", false);
    expect((await series()).map((s) => [s.lado, s.hecha])).toEqual([[null, 1], [null, 0], [null, 0]]);
  });

  it("ajustar el descanso suma sobre lo que queda", async () => {
    const hasta = Date.now() + 60_000;
    await db.sesiones.update("s-ana", { descansoHasta: hasta, descansoDuracion: 90 });
    await Promise.all([ajustarDescanso("s-ana", 15), ajustarDescanso("s-ana", 15)]);
    expect(await datosSesion()).toMatchObject({ descansoHasta: hasta + 30_000, descansoDuracion: 120 });
  });
});

describe("ejercicios", () => {
  it("deshacer «Quitar» no recupera las series eliminadas antes", async () => {
    await sola();
    await quitarSerie("ana-banca-1");
    const deshacer = await quitarEjercicio("ana-banca");
    expect(await ejercicios("ana")).toEqual([]);
    await deshacer();
    expect((await series()).map((s) => s.id)).toEqual(["ana-banca-0"]);
  });

  it("deshacer «Quitar» en pareja lo recupera en las dos sesiones", async () => {
    await enPareja("activa");
    await (await quitarEjercicio("luis-remo"))();
    expect([await ejercicios("ana"), await ejercicios("luis")]).toEqual([["banca", "remo"], ["banca", "remo"]]);
    expect(await series("luis", "remo")).toHaveLength(1);
  });

  it("la nota se queda para las próximas veces", async () => {
    await sola();
    await apuntarNotaEjercicio("ana-banca", "Codos cerrados");
    expect((await prefDe("ana", "banca")).nota).toBe("Codos cerrados");
  });

  it("todo cambio lleva fecha nueva, para que se suba", async () => {
    await sola();
    await editarSesion("s-ana", { nombre: "Pecho" });
    await quitarEjercicio("ana-banca");
    const filas = [await datosSesion(), await db.bloques.get("ana-banca"), await db.series.get("ana-banca-0")];
    for (const f of filas) expect(f!.actualizado).toBeGreaterThan(1);
  });
});

describe("sustituir", () => {
  const banca = { id: "banca", registro: "peso_reps" as const }, press = { id: "press", registro: "peso_reps" as const };
  const plancha = { id: "plancha", registro: "tiempo" as const };
  const objetivo = { series: 2, repsMin: 6, repsMax: 8, kg: 80, segundos: null };
  const tarjetas = async (de: string) => (await cargarSesion(`s-${de}`))!.bloques.map((b) => b.tarjeta);

  it("si se registran igual pasan las series, y el objetivo pierde los kilos", async () => {
    await sola();
    await db.bloques.update("ana-banca", { objetivo });
    const deshacer = await sustituirEjercicio("ana-banca", banca, press);
    expect(await ejercicios("ana")).toEqual(["press"]);
    expect((await series()).map((s) => [s.kg, s.hecha])).toEqual([[60, 1], [null, 0]]);
    expect((await db.bloques.get("ana-banca"))!.objetivo).toEqual({ ...objetivo, kg: null });
    await deshacer!();
    expect(await db.bloques.get("ana-banca")).toMatchObject({ ejercicioId: "banca", objetivo });
  });

  it("si se registran distinto, lo hecho se queda y el nuevo empieza debajo con lo que faltaba, vacío", async () => {
    await sola();
    await db.bloques.update("ana-banca", { objetivo });
    await db.bloques.add({ ...bloque("remo", "ana", "remo", 1), tarjeta: null });
    await escribirSerie("ana-banca-1", { kg: 70 });
    const deshacer = await sustituirEjercicio("ana-banca", banca, plancha);
    expect(await ejercicios("ana")).toEqual(["banca", "plancha", "remo"]);
    const c = (await cargarSesion("s-ana"))!;
    expect(c.bloques.map((b) => b.orden)).toEqual([0, 1, 2]);
    expect(c.bloques[1]!.objetivo).toBeNull();
    expect(c.porBloque.get("ana-banca")!.map((s) => s.id)).toEqual(["ana-banca-0"]);
    expect(c.porBloque.get(c.bloques[1]!.id)!.map((s) => [s.kg, s.hecha])).toEqual([[null, 0]]);
    await deshacer!();
    expect(await ejercicios("ana")).toEqual(["banca", "remo"]);
    expect((await series()).map((s) => [s.kg, s.hecha])).toEqual([[60, 1], [70, 0]]);
  });

  it("sin nada hecho, el nuevo ocupa su sitio", async () => {
    await sola();
    await desmarcarSerie("ana-banca-0");
    await sustituirEjercicio("ana-banca", banca, plancha);
    expect(await ejercicios("ana")).toEqual(["plancha"]);
    expect((await series()).map((s) => [s.kg, s.reps])).toEqual([[null, null], [null, null]]);
  });

  it("con todo hecho, el nuevo empieza con una serie", async () => {
    await sola();
    await quitarSerie("ana-banca-1");
    await sustituirEjercicio("ana-banca", banca, plancha);
    const c = (await cargarSesion("s-ana"))!;
    expect(c.bloques.map((b) => c.porBloque.get(b.id)!.length)).toEqual([1, 1]);
  });

  it("en pareja se decide sesión por sesión, y el nuevo queda en una tarjeta común", async () => {
    await enPareja("activa");
    await desmarcarSerie("luis-banca-0");
    const deshacer = await sustituirEjercicio("ana-banca", banca, plancha);
    expect(await ejercicios("ana")).toEqual(["banca", "plancha", "remo"]);
    expect(await ejercicios("luis")).toEqual(["plancha", "remo"]);
    const [a, l] = [await tarjetas("ana"), await tarjetas("luis")];
    expect(a[1]).toBe(l[0]);
    expect(a[1]).not.toBe(a[0]);
    await moverEjercicio("ana-banca", 1);
    expect(await ejercicios("ana")).toEqual(["plancha", "banca", "remo"]);
    await moverEjercicio("ana-banca", -1);
    await deshacer!();
    expect([await ejercicios("ana"), await ejercicios("luis")]).toEqual([["banca", "remo"], ["banca", "remo"]]);
    expect(await tarjetas("luis")).toEqual(["banca", "remo"]);
  });

  it("deshacer respeta lo apuntado después cuando las series son las mismas", async () => {
    await sola();
    const deshacer = await sustituirEjercicio("ana-banca", banca, press);
    await marcarSerie("ana-banca-1", "peso_reps", { kg: 50, reps: 10 });
    await fijarDescanso("ana-banca", 45);
    expect(await deshacer!()).toBe(true);
    expect(await ejercicios("ana")).toEqual(["banca"]);
    expect((await series()).map((s) => [s.kg, s.hecha])).toEqual([[60, 1], [50, 1]]);
    expect((await db.bloques.get("ana-banca"))!.descanso).toBe(45);
  });

  it("deshacer no hace nada si ya se ha apuntado algo en el nuevo", async () => {
    await sola();
    const deshacer = await sustituirEjercicio("ana-banca", banca, plancha);
    await marcarSerie("ana-banca-1", "tiempo", { segundos: 30 });
    expect(await deshacer!()).toBe(false);
    expect(await ejercicios("ana")).toEqual(["banca", "plancha"]);
    expect(await db.series.get("ana-banca-1")).toMatchObject({ segundos: 30, hecha: 1 });
  });

  it("deshacer se lleva las series vacías añadidas después al nuevo", async () => {
    await sola();
    const deshacer = await sustituirEjercicio("ana-banca", banca, plancha);
    await anadirSerie((await cargarSesion("s-ana"))!.bloques[1]!.id);
    expect(await deshacer!()).toBe(true);
    expect(await ejercicios("ana")).toEqual(["banca"]);
    expect((await db.series.toArray()).filter((s) => !s.borrado).map((s) => s.id)).toEqual(["ana-banca-0", "ana-banca-1"]);
  });

  it("por el mismo ejercicio no cambia nada", async () => {
    await sola();
    expect(await sustituirEjercicio("ana-banca", banca, banca)).toBeNull();
  });
});

describe("terminar", () => {
  it("descarta lo que no esté marcado y los ejercicios vacíos", async () => {
    await sola();
    await anadirEjercicios("s-ana", ["curl"]);
    expect(await terminarEntreno("s-ana")).toBe("s-ana");
    expect(await ejercicios("ana")).toEqual(["banca"]);
    expect((await series()).map((s) => s.id)).toEqual(["ana-banca-0"]);
    expect(await datosSesion()).toMatchObject({ estado: "terminada", descansoHasta: null });
  });

  it("en pareja, quien no ha hecho nada no deja rastro", async () => {
    await enPareja("activa");
    await desmarcarSerie("ana-banca-0");
    await desmarcarSerie("ana-remo-0");
    expect(await terminarEntreno("s-ana")).toBe("s-luis");
    expect(await ejercicios("ana")).toBeNull();
  });

  it("si es de una rutina, apunta lo que ha cambiado antes de descartar", async () => {
    await sola({ rutinaId: "r" });
    const e = { series: 1, repsMin: 8, repsMax: 8, kg: 60, segundos: null, descanso: null };
    await db.rutinas.add({ id: "r", perfilId: "ana", carpetaId: null, nombre: "Pecho", orden: 0, actualizado: 1, ejercicios: [{ ejercicioId: "banca", ...e }] });
    await anadirEjercicios("s-ana", ["curl"]);
    await terminarEntreno("s-ana");
    expect((await db.meta.get("cambiosRutina:s-ana"))?.valor).toMatchObject({ anadidos: ["curl"], quitados: [] });
  });
});

describe("acompañante", () => {
  it("se añade con una cara por ejercicio y se puede quitar", async () => {
    await sola();
    expect(await anadirPareja("s-ana", "luis")).toBe("ok");
    expect(await anadirPareja("s-ana", "eva")).toBe("completa");
    const suya = (await db.sesiones.where("perfilId").equals("luis").first())!;
    const c = (await cargarSesion(suya.id))!;
    expect(c.bloques.map((b) => b.ejercicioId)).toEqual(["banca"]);
    expect(c.porBloque.get(c.bloques[0]!.id)!.map((s) => [s.kg, s.hecha])).toEqual([[null, 0], [null, 0]]);
    await quitarPareja("s-ana");
    expect(await cargarSesion(suya.id)).toBeNull();
    expect((await datosSesion()).parejaId).toBeNull();
  });

  it("no se añade a quien ya está entrenando", async () => {
    await sola();
    await db.sesiones.add({ ...sesion("s-luis", "luis", "activa"), parejaId: null });
    expect(await anadirPareja("s-ana", "luis")).toBe("ocupada");
  });

  it("recibe un ejercicio que solo tenía la otra persona", async () => {
    await enPareja("activa");
    await db.bloques.update("luis-remo", { borrado: 1 });
    await anadirCara("ana-remo", "s-luis");
    expect(await ejercicios("luis")).toEqual(["banca", "remo"]);
  });
});
