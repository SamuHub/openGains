import { cambiosRutina, fusionarRutina, type Rutina, type RutinaEjercicio, uuidv7 } from "@opengains/core";
import type { Catalogo } from "../gym/catalogo/catalogo";
import { cargarSesion, type SesionCargada } from "./acciones";
import { db } from "./db";

const ahora = () => Date.now();

export async function obtenerRutina(id: string): Promise<Rutina | undefined> {
  const r = await db.rutinas.get(id);
  return r && !r.borrado ? r : undefined;
}

export async function rutinasDe(perfilId: string) {
  const [rutinas, carpetas] = await Promise.all([
    db.rutinas.where("perfilId").equals(perfilId).toArray(),
    db.carpetas.where("perfilId").equals(perfilId).toArray(),
  ]);
  return {
    rutinas: rutinas.filter((r) => !r.borrado).sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es")),
    carpetas: carpetas.filter((c) => !c.borrado).sort((a, b) => a.orden - b.orden),
  };
}

export async function crearRutina(perfilId: string, datos: Partial<Rutina> = {}): Promise<string> {
  const id = uuidv7();
  const n = await db.rutinas.where("perfilId").equals(perfilId).count();
  await db.rutinas.add({
    id, perfilId, carpetaId: null, nombre: "Rutina nueva", ejercicios: [], orden: n, actualizado: ahora(),
    ...datos,
  });
  return id;
}

export async function guardarRutina(id: string, cambio: Partial<Rutina>) {
  await db.rutinas.update(id, { ...cambio, actualizado: ahora() });
}

export async function borrarRutina(id: string) {
  await db.rutinas.update(id, { borrado: 1, actualizado: ahora() });
}
export async function restaurarRutina(id: string) {
  await db.rutinas.update(id, { borrado: 0, actualizado: ahora() });
}

/** Duplica una rutina. */
export async function duplicarRutina(perfilId: string, id: string): Promise<string | null> {
  const r = await obtenerRutina(id);
  if (!r) return null;
  return crearRutina(perfilId, {
    nombre: `${r.nombre} (copia)`, nota: r.nota, carpetaId: r.carpetaId, ejercicios: structuredClone(r.ejercicios),
  });
}

export async function crearCarpeta(perfilId: string, nombre: string) {
  const n = await db.carpetas.where("perfilId").equals(perfilId).count();
  const id = uuidv7();
  await db.carpetas.add({ id, perfilId, nombre, orden: n, actualizado: ahora() });
  return id;
}
export async function renombrarCarpeta(id: string, nombre: string) {
  await db.carpetas.update(id, { nombre, actualizado: ahora() });
}
/** Borra la carpeta; sus rutinas pasan a «Sin carpeta». */
export async function borrarCarpeta(id: string) {
  await db.transaction("rw", db.carpetas, db.rutinas, async () => {
    await db.carpetas.update(id, { borrado: 1, actualizado: ahora() });
    await db.rutinas.where("perfilId").above("").filter((r) => r.carpetaId === id).modify({ carpetaId: null, actualizado: ahora() });
  });
}

/**
 * Ejercicios de un entreno como ejercicios de rutina: mismas series, rango de reps visto y último peso. Con
 * `soloHechos`, solo los bloques con alguna serie hecha (y contando solo esas); si no, todos, y en los que no
 * tienen series hechas cuentan las planeadas. El calentamiento y la vuelta a la calma guiados de antes no entran.
 */
function ejerciciosDeSesion(d: SesionCargada, soloHechos: boolean): RutinaEjercicio[] {
  const ejercicios: RutinaEjercicio[] = [];
  for (const b of d.bloques) {
    if (b.guiado) continue; // de la movilidad guiada de antes
    const todas = (d.porBloque.get(b.id) ?? []).filter((s) => s.tipo !== "calentamiento");
    const hechas = todas.filter((s) => s.hecha === 1);
    if (soloHechos && !hechas.length) continue;
    const ss = hechas.length ? hechas : todas;
    const porLados = ss.some((s) => s.lado);
    const reps = ss.map((s) => s.reps).filter((x): x is number => x != null);
    const ultima = ss.at(-1);
    ejercicios.push({
      ejercicioId: b.ejercicioId, series: Math.max(1, porLados ? Math.ceil(ss.length / 2) : ss.length),
      repsMin: reps.length ? Math.min(...reps) : null, repsMax: reps.length ? Math.max(...reps) : null,
      kg: ultima?.kg ?? null, segundos: ultima?.segundos ?? null, descanso: b.descanso, porLados,
    });
  }
  return ejercicios;
}

/** Rutina a partir de un entreno hecho: mismas series, rango de reps visto y último peso. */
export async function rutinaDesdeSesion(sesionId: string): Promise<string | null> {
  const d = await cargarSesion(sesionId);
  if (!d) return null;
  return crearRutina(d.sesion.perfilId, { nombre: d.sesion.nombre, ejercicios: ejerciciosDeSesion(d, true) });
}

type CambiosRutina = { rutinaId: string; anadidos: string[]; quitados: string[]; ejercicios: RutinaEjercicio[] };
const claveCambios = (sesionId: string) => `cambiosRutina:${sesionId}`;

/**
 * Al pulsar «Terminar»: si el entreno es de una rutina y se le añadieron o quitaron ejercicios, se
 * apunta la propuesta para el resumen. Se calcula antes de terminar porque al terminar se borran los ejercicios sin
 * series hechas, y saltarse un ejercicio no es quitarlo de la rutina.
 */
export async function anotarCambiosRutina(sesionId: string) {
  await db.meta.delete(claveCambios(sesionId));
  const d = await cargarSesion(sesionId);
  if (!d?.sesion.rutinaId) return;
  const rutina = await obtenerRutina(d.sesion.rutinaId);
  if (!rutina) return;
  const sesion = ejerciciosDeSesion(d, false);
  const cambios = cambiosRutina(rutina.ejercicios.map((e) => e.ejercicioId), sesion.map((e) => e.ejercicioId));
  if (!cambios.anadidos.length && !cambios.quitados.length) return;
  const valor: CambiosRutina = { rutinaId: rutina.id, ...cambios, ejercicios: fusionarRutina(rutina.ejercicios, sesion) };
  await db.meta.put({ clave: claveCambios(sesionId), valor });
}

/** La propuesta apuntada al terminar, con la rutina tal como está ahora (null si no hay o la rutina ya no existe). */
export async function cambiosDeRutina(sesionId: string) {
  const c = (await db.meta.get(claveCambios(sesionId)))?.valor as CambiosRutina | undefined;
  const rutina = c && await obtenerRutina(c.rutinaId);
  return c && rutina ? { ...c, rutina } : null;
}

/** Guarda la propuesta en la rutina (o la descarta, con `guardar` falso). */
export async function resolverCambiosRutina(sesionId: string, guardar: boolean) {
  const c = await cambiosDeRutina(sesionId);
  if (c && guardar) await guardarRutina(c.rutinaId, { ejercicios: c.ejercicios });
  await db.meta.delete(claveCambios(sesionId));
}

// ------------------------------------------------------------------------------ compartir

export const FORMATO_RUTINA = "opengains-rutina";

export function exportarRutina(r: Rutina, catalogo: Catalogo) {
  return {
    formato: FORMATO_RUTINA, version: 1, nombre: r.nombre, nota: r.nota ?? "",
    // Los nombres van solo como referencia legible; al importar manda el id.
    ejercicios: r.ejercicios.map((e) => ({ ...e, nombre: catalogo.porId.get(e.ejercicioId)?.nombre ?? e.ejercicioId })),
  };
}

/** Importa una rutina compartida. Los ejercicios que no existan aquí (p. ej. personalizados de otra persona) se omiten. */
export async function importarRutina(json: unknown, perfilId: string, catalogo: Catalogo) {
  const j = json as ReturnType<typeof exportarRutina>;
  if (j?.formato !== FORMATO_RUTINA || !Array.isArray(j.ejercicios)) throw new Error("El archivo no es una rutina de OpenGains.");
  const validos = j.ejercicios.filter((e) => catalogo.porId.has(e.ejercicioId));
  const omitidos = j.ejercicios.length - validos.length;
  const id = await crearRutina(perfilId, {
    nombre: j.nombre || "Rutina importada", nota: j.nota,
    ejercicios: validos.map(({ nombre: _n, ...e }) => e),
  });
  return { id, omitidos };
}

export async function compartirFichero(nombre: string, contenido: string): Promise<"compartido" | "descargado"> {
  const fichero = new File([contenido], nombre, { type: "application/json" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [fichero] })) {
    try {
      await navigator.share({ files: [fichero], title: nombre });
      return "compartido";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "compartido";
    }
  }
  const url = URL.createObjectURL(fichero);
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "descargado";
}
