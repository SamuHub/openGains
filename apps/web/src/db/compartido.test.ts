import "fake-indexeddb/auto";
import type { HistorialCompartido, Serie, Sesion } from "@opengains/core";
import { beforeEach, describe, expect, it } from "vitest";
import { ajustesDe, cargarPareja, claveCompartido, historialCompleto, historialEjercicio, seriesAnteriores } from "./acciones";
import { ajustesPorDefecto, db } from "./db";
import { anadirPareja } from "./entreno";

const serie = (sesionId: string, orden: number, x: Partial<Serie> = {}): Serie =>
  ({ id: `${sesionId}-${orden}`, bloqueId: `b-${sesionId}`, sesionId, orden, tipo: "normal", kg: 60, reps: 8, segundos: null, metros: null, hecha: 1, hechaEn: 1, actualizado: 1, ...x });
const DATOS: HistorialCompartido = {
  pesoCorporal: 78.5, pctPesoCorporal: 0.6, sexo: "female", sesiones: ["sola"],
  bloques: [{ sesionId: "sola", ejercicioId: "banca", fecha: 50, series: [serie("sola", 0, { kg: 70 }), serie("sola", 1, { kg: 70, reps: 7 })] }],
};
const compartir = () => db.meta.put({ clave: claveCompartido("luis"), valor: { traido: 1, datos: DATOS } });

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.perfiles.add({ id: "luis", nombre: "Luis", creado: 1, actualizado: 1 });
  await db.ajustes.add(ajustesPorDefecto("luis"));
  await db.sesiones.add({ id: "s-ana", perfilId: "ana", nombre: "Tarde", inicio: 100, fin: null, estado: "activa", actualizado: 1 } satisfies Sesion);
  await db.bloques.add({ id: "b-ana", perfilId: "ana", sesionId: "s-ana", ejercicioId: "banca", orden: 0, fecha: 100, descanso: null, actualizado: 1 });
  await db.series.add({ ...serie("s-ana", 0, { hecha: 0 }), bloqueId: "b-ana" });
});

describe("lo que comparte la otra persona", () => {
  it("sin nada compartido, ni peso ni historial", async () => {
    expect((await ajustesDe("luis")).pesoCorporal).toBeNull();
    expect(await historialCompleto("luis", "banca", 100)).toEqual([]);
    expect(await seriesAnteriores("luis", "banca", 100)).toEqual([]);
  });

  it("su cara sale con su peso, su sexo, sus series y tantas filas como su última vez", async () => {
    await compartir();
    expect(await anadirPareja("s-ana", "luis")).toBe("ok");
    const pareja = (await cargarPareja((await db.sesiones.get("s-ana"))!))!;
    expect(pareja.ajustes).toMatchObject({ pesoCorporal: 78.5, pctPesoCorporal: 0.6, sexo: "female" });
    expect(pareja.datos.porBloque.get(pareja.datos.bloques[0]!.id)).toHaveLength(2);
    expect((await seriesAnteriores("luis", "banca", 100)).map((s) => s.kg)).toEqual([70, 70]);
    expect((await historialCompleto("luis", "banca", 100)).map((h) => h.fecha)).toEqual([50]);
  });

  it("no entra en su historial ni en sus ajustes de este móvil", async () => {
    await compartir();
    expect(await historialEjercicio("luis", "banca")).toEqual([]);
    expect((await db.ajustes.get("luis"))!.pesoCorporal).toBeNull();
    expect(await db.sesiones.where("perfilId").equals("luis").count()).toBe(0);
  });
});
