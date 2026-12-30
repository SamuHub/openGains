import { agregar, finSemana, inicioSemana, type Entrada, type OpcionesVolumen } from "@opengains/core";
import type { Catalogo } from "../gym/catalogo/catalogo";
import { db } from "./db";

/** «movilidad» y «mixta» son de los entrenos de antes: gastan menos que la fuerza. */
export type TipoSesion = "fuerza" | "movilidad" | "mixta";

/** Ejercicios con sus series de las sesiones terminadas en [desde, hasta). */
export async function entradasEntre(perfilId: string, desde: number, hasta: number, catalogo: Catalogo): Promise<Entrada[]> {
  const sesiones = (await db.sesiones.where("[perfilId+inicio]").between([perfilId, desde], [perfilId, hasta], true, false).toArray())
    .filter((s) => !s.borrado && s.estado === "terminada");
  if (!sesiones.length) return [];
  const ids = sesiones.map((s) => s.id);
  const fecha = new Map(sesiones.map((s) => [s.id, s.inicio]));
  const [bloques, series] = await Promise.all([
    db.bloques.where("sesionId").anyOf(ids).toArray(),
    db.series.where("sesionId").anyOf(ids).toArray(),
  ]);
  const porBloque = new Map<string, typeof series>();
  for (const s of series) if (!s.borrado) porBloque.set(s.bloqueId, [...(porBloque.get(s.bloqueId) ?? []), s]);
  const out: Entrada[] = [];
  for (const b of bloques) {
    const e = catalogo.porId.get(b.ejercicioId);
    if (b.borrado || !e) continue;
    out.push({ sesionId: b.sesionId, fecha: fecha.get(b.sesionId)!, ejercicio: e, series: porBloque.get(b.id) ?? [] });
  }
  return out;
}

export async function resumenMuscularSemana(perfilId: string, catalogo: Catalogo, ahora: number, opciones: OpcionesVolumen) {
  return agregar(await entradasEntre(perfilId, inicioSemana(ahora), finSemana(ahora), catalogo), catalogo.taxonomia, opciones);
}

/** Inicio y tipo de cada sesión terminada (para calendario, racha y mapa de constancia). */
export async function resumenSesiones(perfilId: string, catalogo: Catalogo, desde = 0, hasta = 8.64e15) {
  const entradas = await entradasEntre(perfilId, desde, hasta, catalogo);
  const tipos = new Map<string, { fecha: number; fuerza: boolean; movilidad: boolean }>();
  for (const e of entradas) {
    if (!e.series.some((s) => s.hecha === 1)) continue;
    const t = tipos.get(e.sesionId) ?? { fecha: e.fecha, fuerza: false, movilidad: false };
    if (e.ejercicio.tipo === "movilidad") t.movilidad = true; else t.fuerza = true;
    tipos.set(e.sesionId, t);
  }
  return [...tipos].map(([id, t]) => ({
    id, fecha: t.fecha, tipo: (t.fuerza && t.movilidad ? "mixta" : t.movilidad ? "movilidad" : "fuerza") as TipoSesion,
  }));
}
