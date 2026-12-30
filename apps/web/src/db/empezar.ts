// Empezar un entreno: vacío, repetido, de una rutina o apuntado a posteriori. Lo que viene después está en entreno.ts.
import { type Rutina, uuidv7 } from "@opengains/core";
import { cargarSesion, sesionActiva } from "./acciones";
import { db } from "./db";
import { anadirPareja } from "./entreno";
import { nuevaSerie, seriesVacias } from "./series";

const ahora = () => Date.now();

function nombrePorDefecto(fecha = new Date()) {
  const h = fecha.getHours();
  return h < 12 ? "Entreno de mañana" : h < 20 ? "Entreno de tarde" : "Entreno de noche";
}

export async function empezarSesion(perfilId: string, opciones: { repetirDe?: string; rutina?: Rutina } = {}): Promise<string> {
  const activa = await sesionActiva(perfilId);
  if (activa) return activa.id;
  const id = uuidv7();
  const inicio = ahora();
  const base = opciones.repetirDe ? await cargarSesion(opciones.repetirDe) : null;
  const rutina = opciones.rutina;
  await db.transaction("rw", db.sesiones, db.bloques, db.series, async () => {
    await db.sesiones.add({ id, perfilId, nombre: rutina?.nombre ?? base?.sesion.nombre ?? nombrePorDefecto(), inicio, fin: null,
      estado: "activa", actualizado: inicio, rutinaId: rutina?.id ?? base?.sesion.rutinaId ?? null });
    if (rutina) {
      for (const [i, e] of rutina.ejercicios.entries()) {
        const bid = uuidv7();
        await db.bloques.add({ id: bid, sesionId: id, perfilId, ejercicioId: e.ejercicioId, orden: i, fecha: inicio,
          descanso: e.descanso, porLados: !!e.porLados, actualizado: inicio,
          objetivo: { series: e.series, repsMin: e.repsMin, repsMax: e.repsMax, kg: e.kg, segundos: e.segundos } });
        await db.series.bulkAdd(seriesVacias(id, bid, Array(Math.max(1, e.series)).fill("normal"), !!e.porLados));
      }
      return;
    }
    if (!base) return;
    for (const [i, b] of base.bloques.entries()) {
      const bid = uuidv7();
      await db.bloques.add({ id: bid, sesionId: id, perfilId, ejercicioId: b.ejercicioId, orden: i, fecha: inicio,
        descanso: b.descanso, porLados: b.porLados, medida: b.medida, objetivo: b.objetivo, actualizado: inicio });
      const ss = (base.porBloque.get(b.id) ?? []).filter((s) => s.hecha === 1);
      await db.series.bulkAdd((ss.length ? ss : [null]).map((s, j) => nuevaSerie(id, bid, j, s?.tipo ?? "normal", s?.lado ?? null)));
    }
  });
  return id;
}

/** Registrar un entreno a posteriori: sesión ya terminada que se edita sin temporizador. */
export async function crearSesionPasada(perfilId: string, inicio: number, minutos: number): Promise<string> {
  const id = uuidv7();
  await db.sesiones.add({ id, perfilId, nombre: nombrePorDefecto(new Date(inicio)), inicio, fin: inicio + minutos * 60_000,
    estado: "terminada", actualizado: ahora() });
  return id;
}

/** Pareja elegida en Entrenar para el próximo entreno. Caduca a las 6 horas para no colarse otro día. */
const CADUCA_PAREJA = 6 * 3600_000;
export async function parejaElegida(): Promise<{ perfilId: string; nombre: string } | null> {
  const v = (await db.meta.get("parejaElegida"))?.valor as { perfilId: string; desde: number } | undefined;
  if (!v || Date.now() - v.desde > CADUCA_PAREJA) return null;
  const p = await db.perfiles.get(v.perfilId);
  return p ? { perfilId: p.id, nombre: p.nombre } : null;
}

export async function elegirPareja(perfilId: string | null) {
  if (perfilId) await db.meta.put({ clave: "parejaElegida", valor: { perfilId, desde: Date.now() } });
  else await db.meta.delete("parejaElegida");
}

/** Empieza un entreno (vacío, repetido o de una rutina) con la pareja elegida, si la hay. */
export async function empezarEntreno(perfilId: string, opciones: Parameters<typeof empezarSesion>[1] = {}): Promise<string> {
  const sid = await empezarSesion(perfilId, opciones);
  const p = await parejaElegida();
  if (p && p.perfilId !== perfilId) await anadirPareja(sid, p.perfilId);
  await elegirPareja(null);
  return sid;
}
