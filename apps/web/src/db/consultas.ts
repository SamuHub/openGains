import { calcularRecords, recordsDeSerie, acumular, type Sesion, totales, type Totales, type TipoRecord } from "@opengains/core";
import type { Catalogo } from "../gym/catalogo/catalogo";
import { cargarSesion, historialCompleto, type SesionCargada } from "./acciones";
import { type Ajustes, db } from "./db";

export interface FilaHistorial { sesion: Sesion; totales: Totales; ejercicios: string[]; duracion: number }

export function totalesDe(d: SesionCargada, catalogo: Catalogo, ajustes: Ajustes): Totales {
  return totales(d.bloques.flatMap((b) => {
    const e = catalogo.porId.get(b.ejercicioId);
    return e ? [{ ejercicio: e, series: d.porBloque.get(b.id) ?? [] }] : [];
  }), { pesoCorporal: ajustes.pesoCorporal, pctPesoCorporal: ajustes.pctPesoCorporal });
}

/** Sesiones terminadas con sus totales, de la más reciente a la más antigua. */
export async function historial(perfilId: string, catalogo: Catalogo, ajustes: Ajustes, limite = Infinity): Promise<FilaHistorial[]> {
  const sesiones = (await db.sesiones.where("perfilId").equals(perfilId).toArray())
    .filter((s) => !s.borrado && s.estado === "terminada")
    .sort((a, b) => b.inicio - a.inicio)
    .slice(0, limite);
  const out: FilaHistorial[] = [];
  for (const s of sesiones) {
    const d = await cargarSesion(s.id);
    if (!d) continue;
    out.push({
      sesion: s, totales: totalesDe(d, catalogo, ajustes),
      ejercicios: d.bloques.map((b) => catalogo.porId.get(b.ejercicioId)?.nombre ?? "Ejercicio"),
      duracion: ((s.fin ?? s.inicio) - s.inicio) / 1000,
    });
  }
  return out;
}

export interface RecordSesion { ejercicio: string; tipos: TipoRecord[]; kg: number; reps: number }

/** Récords batidos en una sesión, comparando con todo lo anterior. */
export async function recordsDeSesion(d: SesionCargada, catalogo: Catalogo): Promise<RecordSesion[]> {
  const out: RecordSesion[] = [];
  for (const b of d.bloques) {
    const e = catalogo.porId.get(b.ejercicioId);
    if (!e || !(e.registro === "peso_reps" || e.registro === "lastre")) continue;
    const hist = await historialCompleto(d.sesion.perfilId, e.id, d.sesion.inicio);
    // Primera vez con el ejercicio: no hay récords que batir.
    if (!hist.length) continue;
    const previos = calcularRecords(hist.map((h) => h.series));
    let mejor: RecordSesion | null = null;
    for (const s of d.porBloque.get(b.id) ?? []) {
      const tipos = recordsDeSerie(s, previos);
      if (tipos.length && (!mejor || (s.kg ?? 0) * (1 + (s.reps ?? 0) / 30) > mejor.kg * (1 + mejor.reps / 30))) {
        mejor = { ejercicio: e.nombre, tipos, kg: s.kg ?? 0, reps: s.reps ?? 0 };
      }
      acumular(previos, s);
    }
    if (mejor) out.push(mejor);
  }
  return out;
}
