import { type Ejercicio, type Evolucion, evolucionMarca, type UnidadMarca, unidadMarca, valorMarca } from "@opengains/core";
import { db } from "../db/db";
import type { Catalogo } from "./catalogo/catalogo";

/** Las sesiones terminadas de cada ejercicio, con sus series. */
export async function sesionesPorEjercicio(perfilId: string, catalogo: Catalogo) {
  const terminadas = new Map((await db.sesiones.where("perfilId").equals(perfilId).toArray())
    .filter((s) => !s.borrado && s.estado === "terminada").map((s) => [s.id, s.inicio]));
  const bloques = (await db.bloques.where("perfilId").equals(perfilId).toArray()).filter((b) => !b.borrado && terminadas.has(b.sesionId));
  const series = await db.series.where("bloqueId").anyOf(bloques.map((b) => b.id)).toArray();
  const porBloque = new Map<string, typeof series>();
  for (const s of series) porBloque.set(s.bloqueId, [...(porBloque.get(s.bloqueId) ?? []), s]);
  const porEjercicio = new Map<string, { ejercicio: Ejercicio; sesiones: { fecha: number; series: typeof series }[] }>();
  for (const b of bloques) {
    const e = catalogo.porId.get(b.ejercicioId);
    if (!e) continue;
    const item = porEjercicio.get(e.id) ?? { ejercicio: e, sesiones: [] };
    item.sesiones.push({ fecha: terminadas.get(b.sesionId)!, series: porBloque.get(b.id) ?? [] });
    porEjercicio.set(e.id, item);
  }
  return [...porEjercicio.values()];
}

/** Un ejercicio principal con su evolución. */
export interface EjercicioPrincipal { ejercicio: Ejercicio; unidad: UnidadMarca; evolucion: Evolucion }

/**
 * Ejercicios principales: los que más sesiones tienen (al menos dos), con su evolución desde el primer día o, con
 * `desde`, desde esa fecha. Los de más sesiones primero.
 */
export async function principales(perfilId: string, catalogo: Catalogo, n = 5, desde = -Infinity): Promise<EjercicioPrincipal[]> {
  return (await sesionesPorEjercicio(perfilId, catalogo))
    .flatMap(({ ejercicio, sesiones }) => {
      const unidad = unidadMarca(ejercicio);
      const ev = unidad && evolucionMarca(sesiones.map((s) => ({ fecha: s.fecha, valores: s.series.map((x) => valorMarca(x, ejercicio)) })), desde);
      return ev ? [{ ejercicio, unidad, evolucion: ev }] : [];
    })
    .sort((a, b) => b.evolucion.sesiones - a.evolucion.sesiones || b.evolucion.ahora - a.evolucion.ahora)
    .slice(0, n);
}
