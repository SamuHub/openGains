import { type Bloque, type HistorialCompartido, type Serie, type Sesion, unirHistorial, uuidv7 } from "@opengains/core";
import { type Ajustes, ajustesPorDefecto, db, type PrefEjercicio } from "./db";

const ahora = () => Date.now();
const vivo = <T extends { borrado?: 0 | 1 }>(x: T | undefined): x is T => !!x && !x.borrado;

// ------------------------------------------------------------------------------ perfil

export async function asegurarPerfil(): Promise<string> {
  const activo = (await db.meta.get("perfilActivo"))?.valor as string | undefined;
  if (activo && (await db.perfiles.get(activo))) return activo;
  const existente = await db.perfiles.toCollection().first();
  const id = existente?.id ?? uuidv7();
  await db.transaction("rw", db.perfiles, db.ajustes, db.meta, async () => {
    if (!existente) await db.perfiles.add({ id, nombre: "Yo", creado: ahora(), actualizado: ahora() });
    if (!(await db.ajustes.get(id))) await db.ajustes.add(ajustesPorDefecto(id));
    await db.meta.put({ clave: "perfilActivo", valor: id });
  });
  return id;
}

/** Para comparar nombres sin mayúsculas, acentos ni espacios de más. */
export const normalizarNombre = (n: string) =>
  n.trim().toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ");
const limpiarNombre = (n: string) => n.trim().replace(/\s+/g, " ");

async function crearPerfil(nombre: string): Promise<string> {
  const id = uuidv7();
  await db.transaction("rw", db.perfiles, db.ajustes, async () => {
    await db.perfiles.add({ id, nombre: limpiarNombre(nombre), creado: ahora(), actualizado: ahora() });
    await db.ajustes.add(ajustesPorDefecto(id));
  });
  return id;
}

export async function perfilesLocales() {
  return (await db.perfiles.toArray()).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** El perfil inicial «Yo» aún no tiene nombre: se pide al abrir la app. */
export async function faltaNombre(perfilId: string) {
  if ((await db.meta.get("nombreElegido"))?.valor) return false;
  return (await db.perfiles.get(perfilId))?.nombre === "Yo";
}

/** Perfil de este móvil con ese nombre, o uno nuevo si no existe. */
export async function perfilPorNombre(nombre: string): Promise<string> {
  const clave = normalizarNombre(nombre);
  const existente = (await db.perfiles.toArray()).find((p) => normalizarNombre(p.nombre) === clave);
  return existente?.id ?? crearPerfil(nombre);
}

/**
 * Entrar escribiendo el nombre. Si ya hay un perfil con ese nombre en el móvil, se usa. Si el perfil activo
 * sigue siendo «Yo», recibe el nombre y conserva sus entrenos. Si no, se crea uno nuevo.
 */
export async function entrarConNombre(nombre: string, perfilActivo: string): Promise<string> {
  const clave = normalizarNombre(nombre);
  const perfiles = await db.perfiles.toArray();
  const existente = perfiles.find((p) => normalizarNombre(p.nombre) === clave);
  const activo = perfiles.find((p) => p.id === perfilActivo);
  let id: string;
  if (existente) id = existente.id;
  else if (activo?.nombre === "Yo") {
    await db.perfiles.update(activo.id, { nombre: limpiarNombre(nombre), actualizado: ahora() });
    id = activo.id;
  } else id = await crearPerfil(nombre);
  await activarPerfil(id);
  // El dueño del móvil: es el perfil que se une a la cuenta al sincronizar.
  await db.meta.put({ clave: "perfilDelMovil", valor: id });
  return id;
}

export async function activarPerfil(id: string) {
  await db.meta.bulkPut([{ clave: "perfilActivo", valor: id }, { clave: "nombreElegido", valor: true }]);
}

// ------------------------------------------------------------------------------ preferencias por ejercicio

export async function prefDe(perfilId: string, ejercicioId: string): Promise<PrefEjercicio> {
  const clave = `${perfilId}|${ejercicioId}`;
  return (await db.prefs.get(clave)) ?? { clave, perfilId, ejercicioId, favorito: 0, nota: "", descanso: null, actualizado: 0 };
}

export async function guardarPref(perfilId: string, ejercicioId: string, cambio: Partial<PrefEjercicio>) {
  const p = await prefDe(perfilId, ejercicioId);
  await db.prefs.put({ ...p, ...cambio, actualizado: ahora() });
}

// ------------------------------------------------------------------------------ lecturas

/**
 * Lo que el servidor cuenta de la otra persona del entreno en pareja. Se queda en `meta`: no es de este móvil, así
 * que no entra en su historial, no se sincroniza ni va en las copias.
 */
export interface CompartidoGuardado { traido: number; datos: HistorialCompartido }
export const claveCompartido = (perfilId: string) => `compartido.${perfilId}`;
const compartidoDe = async (perfilId: string) =>
  ((await db.meta.get(claveCompartido(perfilId)))?.valor as CompartidoGuardado | undefined)?.datos ?? null;

/** Ajustes de una persona de este móvil. En pareja, con el peso y el sexo que da su cuenta. */
export async function ajustesDe(perfilId: string): Promise<Ajustes> {
  const a = { ...ajustesPorDefecto(perfilId), ...(await db.ajustes.get(perfilId)) }, c = await compartidoDe(perfilId);
  return c ? { ...a, pesoCorporal: c.pesoCorporal ?? a.pesoCorporal, pctPesoCorporal: c.pctPesoCorporal ?? a.pctPesoCorporal, sexo: c.sexo ?? a.sexo } : a;
}

/** Lo hecho antes en un ejercicio, sesión a sesión y de antigua a reciente, con lo que comparte la cuenta de esa persona. */
export async function historialCompleto(perfilId: string, ejercicioId: string, antesDe: number): Promise<{ fecha: number; series: Serie[] }[]> {
  const locales = (await historialEjercicio(perfilId, ejercicioId, antesDe))
    .map(({ sesion, series }) => ({ sesionId: sesion.id, ejercicioId, fecha: sesion.inicio, series }));
  const c = await compartidoDe(perfilId);
  return c ? unirHistorial(locales, c, ejercicioId, antesDe) : locales;
}

/** Series de la última sesión terminada con ese ejercicio (anterior a `antesDe`). */
export async function seriesAnteriores(perfilId: string, ejercicioId: string, antesDe: number): Promise<Serie[]> {
  if (await compartidoDe(perfilId)) return (await historialCompleto(perfilId, ejercicioId, antesDe)).at(-1)?.series ?? [];
  const bloques = await db.bloques
    .where("[perfilId+ejercicioId+fecha]")
    .between([perfilId, ejercicioId, 0], [perfilId, ejercicioId, antesDe], true, false)
    .reverse()
    .toArray();
  for (const b of bloques) {
    if (b.borrado) continue;
    const s = await db.sesiones.get(b.sesionId);
    if (!vivo(s) || s.estado !== "terminada") continue;
    const series = (await db.series.where("bloqueId").equals(b.id).toArray()).filter((x) => vivo(x) && x.hecha === 1);
    if (series.length) return series.sort((a, c) => a.orden - c.orden);
  }
  return [];
}

/** Todas las series hechas de un ejercicio, agrupadas por sesión terminada (de antigua a reciente). */
export async function historialEjercicio(perfilId: string, ejercicioId: string, antesDe = Infinity) {
  const bloques = (await db.bloques
    .where("[perfilId+ejercicioId+fecha]")
    .between([perfilId, ejercicioId, 0], [perfilId, ejercicioId, Math.min(antesDe, 8.64e15)], true, false)
    .toArray()).filter(vivo);
  const out: { sesion: Sesion; series: Serie[] }[] = [];
  for (const b of bloques) {
    const sesion = await db.sesiones.get(b.sesionId);
    if (!vivo(sesion) || sesion.estado !== "terminada") continue;
    const series = (await db.series.where("bloqueId").equals(b.id).toArray())
      .filter((x) => vivo(x) && x.hecha === 1).sort((a, c) => a.orden - c.orden);
    if (series.length) out.push({ sesion, series });
  }
  return out;
}

export async function cargarSesion(id: string) {
  const sesion = await db.sesiones.get(id);
  if (!vivo(sesion)) return null;
  const bloques = (await db.bloques.where("sesionId").equals(id).toArray()).filter(vivo).sort((a, b) => a.orden - b.orden);
  const series = (await db.series.where("sesionId").equals(id).toArray()).filter(vivo);
  const porBloque = new Map<string, Serie[]>();
  for (const b of bloques) porBloque.set(b.id, []);
  for (const s of series) porBloque.get(s.bloqueId)?.push(s);
  for (const l of porBloque.values()) l.sort((a, b) => a.orden - b.orden);
  return { sesion, bloques, porBloque };
}
export type SesionCargada = NonNullable<Awaited<ReturnType<typeof cargarSesion>>>;

export async function sesionActiva(perfilId: string) {
  return (await db.sesiones.where("[perfilId+estado]").equals([perfilId, "activa"]).toArray()).find(vivo) ?? null;
}

// ------------------------------------------------------------------------------ Modo Pareja

/** Clave de la tarjeta de un bloque: común a las caras de los dos participantes. */
export const claveTarjeta = (b: Bloque) => b.tarjeta ?? b.id;

/** Sesiones del mismo entreno: la indicada primero y, en Modo Pareja, la del acompañante. */
export async function sesionesDelEntreno(id: string): Promise<Sesion[]> {
  const s = await db.sesiones.get(id);
  if (!vivo(s)) return [];
  if (!s.parejaId) return [s];
  const otras = (await db.sesiones.where("parejaId").equals(s.parejaId).toArray()).filter((x) => vivo(x) && x.id !== id);
  return [s, ...otras];
}

/** La otra mitad de un entreno en pareja, con el nombre y los ajustes de su titular. */
export async function cargarPareja(sesion: Sesion) {
  if (!sesion.parejaId) return null;
  const otra = (await db.sesiones.where("parejaId").equals(sesion.parejaId).toArray()).find((x) => vivo(x) && x.id !== sesion.id);
  if (!otra) return null;
  const datos = await cargarSesion(otra.id);
  if (!datos) return null;
  const perfil = await db.perfiles.get(otra.perfilId);
  return { datos, nombre: perfil?.nombre ?? "Pareja", ajustes: await ajustesDe(otra.perfilId) };
}

/** Participantes de un entreno, con el nombre de cada uno (uno solo si no es en pareja). */
export async function participantes(sesionId: string) {
  const ss = await sesionesDelEntreno(sesionId);
  return Promise.all(ss.map(async (s) => ({ sesion: s, nombre: (await db.perfiles.get(s.perfilId))?.nombre ?? "" })));
}
