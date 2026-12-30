// Órdenes de un entreno ya empezado: todo lo que lo cambia pasa por aquí. Cada orden se guarda entera o no se
// guarda, y las que se pueden deshacer devuelven cómo. En curso, los cambios de ejercicios llegan a las sesiones de los
// dos participantes; terminado, cada titular corrige solo la suya (PLAN, Modo Pareja, decisión 4).
import {
  type Bloque, type CampoSerie, completarSerie, type Ejercicio, objetivoSustituido, puedePasar, type Registro, repartirSeries, type Serie, type Sesion,
  type TipoSerie, uuidv7, type ValoresSerie,
} from "@opengains/core";
import { cargarSesion, claveTarjeta, guardarPref, prefDe, seriesAnteriores, sesionActiva, sesionesDelEntreno } from "./acciones";
import { ajustesPorDefecto, db } from "./db";
import { anotarCambiosRutina } from "./rutinas";
import { nuevaSerie, seriesVacias } from "./series";

export type Deshacer = () => Promise<void>;

const ahora = () => Date.now();
const vivo = <T extends { borrado?: 0 | 1 }>(x: T | undefined): x is T => !!x && !x.borrado;

/** Ejecuta una orden en una sola transacción: si algo falla, no se guarda nada. */
const orden = <T>(fn: () => Promise<T>): Promise<T> =>
  db.transaction("rw", [db.sesiones, db.bloques, db.series, db.prefs, db.ajustes, db.rutinas, db.meta], fn);

const cambiarSesion = (id: string, cambio: Partial<Sesion>) => db.sesiones.update(id, { ...cambio, actualizado: ahora() });
const cambiarBloque = (id: string, cambio: Partial<Bloque>) => db.bloques.update(id, { ...cambio, actualizado: ahora() });
const cambiarSerie = (id: string, cambio: Partial<Serie>) => db.series.update(id, { ...cambio, actualizado: ahora() });

const seriesDe = async (bloqueId: string) =>
  (await db.series.where("bloqueId").equals(bloqueId).toArray()).filter(vivo).sort((a, b) => a.orden - b.orden);

/** Sesiones a las que llega un cambio de ejercicios: las de los dos en curso, solo la propia si ya ha terminado. */
async function sesionesQueCambian(id: string): Promise<Sesion[]> {
  const [propia, ...otras] = await sesionesDelEntreno(id);
  if (!propia) return [];
  return propia.estado === "activa" ? [propia, ...otras.filter((s) => s.estado === "activa")] : [propia];
}

/** Bloques de la tarjeta que se quitan o sustituyen a la vez: en pareja y en curso, los de los dos. */
async function bloquesDeTarjeta(bloqueId: string): Promise<Bloque[]> {
  const b = await db.bloques.get(bloqueId);
  if (!vivo(b)) return [];
  const ids = (await sesionesQueCambian(b.sesionId)).map((s) => s.id);
  return (await db.bloques.where("sesionId").anyOf(ids).toArray()).filter((x) => vivo(x) && claveTarjeta(x) === claveTarjeta(b));
}

// ------------------------------------------------------------------------------ series

/** Marca la serie con lo escrito y, en lo vacío, lo sugerido, y empieza el descanso si el entreno está en curso. */
async function darPorHecha(serieId: string, registro: Registro, sugerido: Partial<ValoresSerie> | null): Promise<{ falta: CampoSerie } | { serie: Serie } | null> {
  const s = await db.series.get(serieId);
  const b = s && await db.bloques.get(s.bloqueId);
  const sesion = s && await db.sesiones.get(s.sesionId);
  if (!vivo(s) || !vivo(b) || !vivo(sesion)) return null;
  const { valores, falta } = completarSerie(s, sugerido, registro, b.medida);
  if (falta) return { falta };
  const cambio = { ...valores, hecha: 1 as const, hechaEn: ahora() };
  await cambiarSerie(s.id, cambio);
  if (sesion.estado === "activa") {
    const d = b.descanso ?? (await prefDe(sesion.perfilId, b.ejercicioId)).descanso
      ?? (await db.ajustes.get(sesion.perfilId))?.descanso ?? ajustesPorDefecto(sesion.perfilId).descanso;
    if (d > 0) await cambiarSesion(sesion.id, { descansoHasta: ahora() + d * 1000, descansoDuracion: d });
  }
  return { serie: { ...s, ...cambio } };
}

/** Da por hecha una serie. Si falta un dato necesario no guarda nada y dice cuál; si la serie ya no existe, null. */
export const marcarSerie = (serieId: string, registro: Registro, sugerido: Partial<ValoresSerie> | null) =>
  orden(() => darPorHecha(serieId, registro, sugerido));

export const desmarcarSerie = (serieId: string) => orden(async () => { await cambiarSerie(serieId, { hecha: 0, hechaEn: null }); });

export const escribirSerie = (serieId: string, valores: Partial<ValoresSerie>) => orden(async () => { await cambiarSerie(serieId, valores); });

export const cambiarTipoSerie = (serieId: string, tipo: TipoSerie) => orden(async () => { await cambiarSerie(serieId, { tipo }); });

/** Pone en marcha el cronómetro de una serie, o la cuenta atrás si hay objetivo. */
export const empezarCrono = (serieId: string, objetivo: number | null) => orden(async () => {
  const s = await db.series.get(serieId);
  if (vivo(s)) await cambiarSesion(s.sesionId, { crono: { serieId, inicio: ahora(), objetivo } });
});

/** Para el cronómetro, apunta el tiempo y da la serie por hecha. */
export const terminarCrono = (serieId: string, segundos: number, registro: Registro, sugerido: Partial<ValoresSerie> | null) => orden(async () => {
  const s = await db.series.get(serieId);
  if (!vivo(s)) return null;
  await cambiarSesion(s.sesionId, { crono: null });
  await cambiarSerie(s.id, { segundos });
  return darPorHecha(s.id, registro, sugerido);
});

/** Añade una serie al final, del mismo tipo que la última (o una por cada lado). */
export const anadirSerie = (bloqueId: string) => orden(async () => {
  const bloque = await db.bloques.get(bloqueId);
  if (!vivo(bloque)) return;
  const ultima = (await seriesDe(bloque.id)).at(-1);
  const tipo = ultima && ultima.tipo !== "calentamiento" ? ultima.tipo : "normal";
  const o = (ultima?.orden ?? -1) + 1;
  if (bloque.porLados) await db.series.bulkAdd([nuevaSerie(bloque.sesionId, bloque.id, o, tipo, "izq"), nuevaSerie(bloque.sesionId, bloque.id, o + 1, tipo, "der")]);
  else await db.series.add(nuevaSerie(bloque.sesionId, bloque.id, o, tipo));
});

export const quitarSerie = (serieId: string) => orden(async (): Promise<Deshacer> => {
  await cambiarSerie(serieId, { borrado: 1 });
  return () => orden(async () => { await cambiarSerie(serieId, { borrado: 0 }); });
});

/** Activa o desactiva el registro por lados: cada serie pasa a ser una pareja izquierda/derecha o al revés. */
export const cambiarPorLados = (bloqueId: string, activo: boolean) => orden(async () => {
  const ss = await seriesDe(bloqueId);
  await cambiarBloque(bloqueId, { porLados: activo });
  let o = 0;
  for (const s of ss) {
    if (!activo) {
      if (s.lado === "der" && s.hecha !== 1) await cambiarSerie(s.id, { borrado: 1 });
      else await cambiarSerie(s.id, { lado: null, orden: o++ });
    } else if (s.lado) await cambiarSerie(s.id, { orden: o++ });
    else {
      await cambiarSerie(s.id, { lado: "izq", orden: o++ });
      await db.series.add({ ...s, id: uuidv7(), lado: "der", orden: o++, hecha: 0, hechaEn: null, actualizado: ahora() });
    }
  }
});

// ------------------------------------------------------------------------------ ejercicios

/** Añade ejercicios al final, con la estructura de la última vez de cada titular o 3 series si es la primera. */
export const anadirEjercicios = (sesionId: string, ejercicioIds: readonly string[]) => orden(async () => {
  const sesiones = await sesionesQueCambian(sesionId);
  const existentes = (await db.bloques.where("sesionId").anyOf(sesiones.map((s) => s.id)).toArray()).filter(vivo);
  let o = existentes.reduce((m, b) => Math.max(m, b.orden + 1), 0);
  for (const ejercicioId of ejercicioIds) {
    // En Modo Pareja, un bloque por participante con la misma tarjeta.
    const tarjeta = sesiones.length > 1 ? uuidv7() : null;
    for (const sesion of sesiones) {
      const bid = uuidv7();
      const ant = await seriesAnteriores(sesion.perfilId, ejercicioId, sesion.inicio);
      const porLados = ant.some((s) => s.lado);
      await db.bloques.add({ id: bid, sesionId: sesion.id, perfilId: sesion.perfilId, ejercicioId, orden: o, fecha: sesion.inicio,
        descanso: null, tarjeta, actualizado: ahora(), ...(porLados ? { porLados: true } : {}) });
      const tipos: TipoSerie[] = ant.length ? ant.filter((s) => s.lado !== "der").map((s) => s.tipo) : ["normal", "normal", "normal"];
      await db.series.bulkAdd(seriesVacias(sesion.id, bid, tipos, porLados));
    }
    o++;
  }
});

/** Quita un ejercicio con sus series. Al deshacer vuelve lo que había, sin las series eliminadas antes. */
export const quitarEjercicio = (bloqueId: string) => orden(async (): Promise<Deshacer> => {
  const bloques = (await bloquesDeTarjeta(bloqueId)).map((b) => b.id);
  const series = (await db.series.where("bloqueId").anyOf(bloques).toArray()).filter(vivo).map((s) => s.id);
  const poner = async (borrado: 0 | 1) => {
    for (const id of bloques) await cambiarBloque(id, { borrado });
    for (const id of series) await cambiarSerie(id, { borrado });
  };
  await poner(1);
  return () => orden(() => poner(0));
});

/** Tarjetas de esas sesiones en su orden, cada una con sus bloques. */
async function tarjetasDe(sesiones: Sesion[]): Promise<Bloque[][]> {
  const tarjetas = new Map<string, Bloque[]>();
  for (const b of (await db.bloques.where("sesionId").anyOf(sesiones.map((s) => s.id)).toArray()).filter(vivo))
    tarjetas.set(claveTarjeta(b), [...(tarjetas.get(claveTarjeta(b)) ?? []), b]);
  return [...tarjetas.entries()]
    .map(([k, l]) => ({ k, l, o: Math.min(...l.map((b) => b.orden)) }))
    .sort((a, b) => a.o - b.o || a.k.localeCompare(b.k))
    .map((t) => t.l);
}

async function numerar(tarjetas: Bloque[][]) {
  for (const [k, t] of tarjetas.entries()) for (const b of t) if (b.orden !== k) await cambiarBloque(b.id, { orden: k });
}

/** Los campos de `antes` que han cambiado en `despues`, o null si no ha cambiado ninguno. */
function diferencia<T extends object>(antes: T, despues: T): Partial<T> | null {
  const claves = [...new Set([...Object.keys(antes), ...Object.keys(despues)])] as (keyof T)[];
  const distintas = claves.filter((k) => k !== "actualizado" && JSON.stringify(antes[k]) !== JSON.stringify(despues[k]));
  return distintas.length ? Object.fromEntries(distintas.map((k) => [k, antes[k]])) as Partial<T> : null;
}

/**
 * Ejecuta un cambio en esas sesiones y devuelve cómo deshacerlo: revierte solo lo que cambió, sin tocar lo escrito
 * después. `cambio` devuelve los bloques que empiezan de cero: si ya se ha apuntado algo en ellos, deshacer lo perdería,
 * así que no hace nada y devuelve false.
 */
async function conVueltaAtras(sesiones: Sesion[], cambio: () => Promise<string[]>): Promise<() => Promise<boolean>> {
  const ids = sesiones.map((s) => s.id);
  const leer = async () => {
    const [bloques, series] = [await db.bloques.where("sesionId").anyOf(ids).toArray(), await db.series.where("sesionId").anyOf(ids).toArray()];
    return { bloques: new Map(bloques.map((b) => [b.id, b])), series: new Map(series.map((s) => [s.id, s])) };
  };
  const antes = await leer();
  const deCero = await cambio();
  const despues = await leer();
  return () => orden(async () => {
    const enNuevos = (await db.series.where("bloqueId").anyOf(deCero).toArray()).filter(vivo);
    const apuntada = (s: Serie) => s.hecha === 1 || CAMPOS_SERIE.some((c) => s[c] != null);
    if (enNuevos.some(apuntada)) return false;
    for (const [id, b] of despues.bloques) {
      const previo = antes.bloques.get(id), d = previo && diferencia(previo, b);
      if (!previo) await cambiarBloque(id, { borrado: 1 });
      else if (d) await cambiarBloque(id, d);
    }
    for (const s of enNuevos) if (!antes.series.has(s.id)) await cambiarSerie(s.id, { borrado: 1 });
    for (const [id, s] of despues.series) {
      const previa = antes.series.get(id), d = previa && diferencia(previa, s);
      if (d) await cambiarSerie(id, d);
    }
    return true;
  });
}

const SIN_VALORES: ValoresSerie = { kg: null, reps: null, segundos: null, metros: null, respiraciones: null };
const CAMPOS_SERIE = Object.keys(SIN_VALORES) as CampoSerie[];

/**
 * Cambia un ejercicio por otro. Si se registran igual, las series pasan al nuevo. Si no, las hechas se quedan en el
 * anterior y el nuevo empieza debajo con las que faltaban, vacías (o con una, si estaban todas hechas). En pareja se
 * decide sesión por sesión: quien no tenía ninguna hecha deja el anterior. Null si no hay nada que cambiar. Deshacer
 * devuelve false, y no hace nada, si ya se ha apuntado algo en el nuevo.
 */
export const sustituirEjercicio = (bloqueId: string, de: Pick<Ejercicio, "id" | "registro">, a: Pick<Ejercicio, "id" | "registro">) =>
  orden(async (): Promise<(() => Promise<boolean>) | null> => {
    const bloques = await bloquesDeTarjeta(bloqueId);
    if (!bloques.length || de.id === a.id) return null;
    const sesiones = await sesionesQueCambian(bloques[0]!.sesionId);
    return conVueltaAtras(sesiones, async () => {
      if (puedePasar(de.registro, a.registro)) {
        for (const b of bloques) await cambiarBloque(b.id, { ejercicioId: a.id, objetivo: objetivoSustituido(b.objetivo, de.registro, a.registro) });
        return []; // las series son las mismas: lo que se apunte después vale para los dos
      }
      const reparto = new Map<string, ReturnType<typeof repartirSeries<Serie>>>();
      for (const b of bloques) reparto.set(b.id, repartirSeries(await seriesDe(b.id)));
      const separados = bloques.filter((b) => reparto.get(b.id)!.hechas.length);
      const tarjetas = await tarjetasDe(sesiones);
      // Si alguien conserva el anterior, el nuevo va en una tarjeta aparte, común a los dos.
      const aparte = separados.length ? { tarjeta: bloques.length > 1 ? uuidv7() : null } : {};
      const nuevos: Bloque[] = [];
      for (const b of bloques) {
        const { hechas, faltan } = reparto.get(b.id)!;
        const nuevo: Bloque = { ...b, ejercicioId: a.id, objetivo: null, medida: null, nota: "", ...aparte, actualizado: ahora() };
        if (hechas.length) nuevo.id = uuidv7();
        await db.bloques.put(nuevo);
        nuevos.push(nuevo);
        for (const [i, s] of faltan.entries()) await cambiarSerie(s.id, { ...SIN_VALORES, bloqueId: nuevo.id, orden: i });
        if (!faltan.length) await db.series.bulkAdd(seriesVacias(b.sesionId, nuevo.id, ["normal"], !!b.porLados));
      }
      if (separados.length) {
        tarjetas.splice(tarjetas.findIndex((t) => t.some((b) => b.id === bloqueId)), 1, separados, nuevos);
        await numerar(tarjetas);
      }
      return nuevos.map((b) => b.id);
    });
  });

/** Mueve un ejercicio un puesto arriba o abajo. */
export const moverEjercicio = (bloqueId: string, delta: -1 | 1) => orden(async () => {
  const movido = await db.bloques.get(bloqueId);
  if (!vivo(movido)) return;
  const tarjetas = await tarjetasDe(await sesionesQueCambian(movido.sesionId));
  const i = tarjetas.findIndex((t) => t.some((b) => b.id === movido.id));
  const j = i + delta;
  if (i < 0 || j < 0 || j >= tarjetas.length) return;
  [tarjetas[i], tarjetas[j]] = [tarjetas[j]!, tarjetas[i]!];
  await numerar(tarjetas);
});

/** Nota del ejercicio: se queda para las próximas veces, así que la del bloque (de antes) se vacía. */
export const apuntarNotaEjercicio = (bloqueId: string, nota: string) => orden(async () => {
  const b = await db.bloques.get(bloqueId);
  if (!vivo(b)) return;
  await guardarPref(b.perfilId, b.ejercicioId, { nota });
  await cambiarBloque(b.id, { nota: "" });
});

/** Descanso del ejercicio, en este entreno y en los próximos. */
export const fijarDescanso = (bloqueId: string, segundos: number) => orden(async () => {
  const b = await db.bloques.get(bloqueId);
  if (!vivo(b)) return;
  await guardarPref(b.perfilId, b.ejercicioId, { descanso: segundos });
  await cambiarBloque(b.id, { descanso: segundos });
});

// ------------------------------------------------------------------------------ descanso en curso

export const ajustarDescanso = (sesionId: string, d: number) => orden(async () => {
  const s = await db.sesiones.get(sesionId);
  if (!vivo(s)) return;
  await cambiarSesion(s.id, { descansoHasta: Math.max(ahora() + 1000, (s.descansoHasta ?? ahora()) + d * 1000),
    descansoDuracion: Math.max(1, (s.descansoDuracion ?? 1) + d) });
});

export const quitarDescanso = (sesionId: string) => orden(async () => { await cambiarSesion(sesionId, { descansoHasta: null }); });

// ------------------------------------------------------------------------------ el entreno

export const editarSesion = (id: string, cambio: Partial<Pick<Sesion, "nombre" | "nota" | "valoracion">>) =>
  orden(async () => { await cambiarSesion(id, cambio); });

async function borrarSesion(id: string) {
  await cambiarSesion(id, { borrado: 1 });
  await db.bloques.where("sesionId").equals(id).modify({ borrado: 1, actualizado: ahora() });
  await db.series.where("sesionId").equals(id).modify({ borrado: 1, actualizado: ahora() });
}

/** Descarta las series sin marcar y los ejercicios que se quedan vacíos. */
async function descartarSinMarcar(sesionId: string) {
  const c = await cargarSesion(sesionId);
  for (const b of c?.bloques ?? []) {
    const ss = c!.porBloque.get(b.id) ?? [];
    for (const s of ss) if (s.hecha !== 1) await cambiarSerie(s.id, { borrado: 1 });
    if (!ss.some((s) => s.hecha === 1)) await cambiarBloque(b.id, { borrado: 1 });
  }
}

/**
 * Termina el entreno: descarta lo que no esté marcado y, si es de una rutina, apunta qué ha cambiado respecto a ella para
 * el resumen. En pareja, cada participante con alguna serie hecha guarda su sesión; quien no hizo nada no deja
 * rastro. Devuelve la primera sesión guardada (la propia si hay).
 */
export const terminarEntreno = (sesionId: string) => orden(async (): Promise<string | null> => {
  const sesiones = await sesionesDelEntreno(sesionId);
  // Antes de descartar: al hacerlo desaparecen los ejercicios sin series.
  if (sesiones.length === 1 && sesiones[0]!.rutinaId) await anotarCambiosRutina(sesionId);
  let primera: string | null = null;
  for (const s of sesiones) {
    const hechas = (await db.series.where("sesionId").equals(s.id).toArray()).some((x) => vivo(x) && x.hecha === 1);
    if (!hechas && sesiones.length > 1) { await borrarSesion(s.id); continue; }
    await descartarSinMarcar(s.id);
    await cambiarSesion(s.id, { estado: "terminada", fin: s.fin ?? ahora(), descansoHasta: null });
    primera ??= s.id;
  }
  return primera;
});

/** Al acabar de corregir un entreno terminado: descarta lo que no esté marcado, solo en la sesión de su titular. */
export const cerrarCorreccion = (sesionId: string) => orden(() => descartarSinMarcar(sesionId));

/** Descarta el entreno en curso (el de los dos, en pareja) o elimina la sesión de su titular si ya ha terminado. */
export const eliminarEntreno = (sesionId: string) => orden(async () => {
  for (const s of await sesionesQueCambian(sesionId)) await borrarSesion(s.id);
});

// ------------------------------------------------------------------------------ Modo Pareja

/**
 * Crea la cara de un participante a partir del bloque de la otra persona. Con objetivo de rutina se copia
 * la estructura de series (sin el peso objetivo, que es de la otra persona); si no, se usa la última vez
 * de ese participante y, si nunca lo ha hecho, la de la otra cara.
 */
async function crearCara(sesion: Sesion, molde: Bloque) {
  const ant = await seriesAnteriores(sesion.perfilId, molde.ejercicioId, sesion.inicio);
  const usarAnt = !molde.objetivo && ant.length > 0;
  const base = usarAnt ? ant : await seriesDe(molde.id);
  const porLados = usarAnt ? ant.some((s) => s.lado) : !!molde.porLados;
  const tipos = base.filter((s) => s.lado !== "der").map((s) => s.tipo);
  const bid = uuidv7();
  if (!molde.tarjeta) await cambiarBloque(molde.id, { tarjeta: molde.id });
  await db.bloques.add({ id: bid, sesionId: sesion.id, perfilId: sesion.perfilId, ejercicioId: molde.ejercicioId, orden: molde.orden,
    fecha: sesion.inicio, descanso: null, porLados, medida: molde.medida ?? null, tarjeta: claveTarjeta(molde), actualizado: ahora(),
    objetivo: molde.objetivo ? { ...molde.objetivo, kg: null } : null });
  await db.series.bulkAdd(seriesVacias(sesion.id, bid, tipos.length ? tipos : ["normal"], porLados));
}

export type ResultadoPareja = "ok" | "misma" | "ocupada" | "completa";

/** Añade a un acompañante al entreno: su propia sesión, vinculada, con una cara en cada tarjeta. */
export const anadirPareja = (sesionId: string, perfilPareja: string) => orden(async (): Promise<ResultadoPareja> => {
  const c = await cargarSesion(sesionId);
  if (!c) return "completa";
  if (c.sesion.perfilId === perfilPareja) return "misma";
  if ((await sesionesDelEntreno(sesionId)).length > 1) return "completa";
  if (await sesionActiva(perfilPareja)) return "ocupada";
  const parejaId = c.sesion.parejaId ?? c.sesion.id;
  const sesion: Sesion = { id: uuidv7(), perfilId: perfilPareja, nombre: c.sesion.nombre, inicio: c.sesion.inicio,
    fin: c.sesion.fin, estado: c.sesion.estado, rutinaId: null, parejaId, actualizado: ahora() };
  await cambiarSesion(c.sesion.id, { parejaId });
  await db.sesiones.add(sesion);
  for (const b of c.bloques) await crearCara(sesion, b);
  return "ok";
});

/** Añade a un participante un ejercicio que solo tenía la otra persona. */
export const anadirCara = (bloqueId: string, sesionId: string) => orden(async () => {
  const [molde, sesion] = [await db.bloques.get(bloqueId), await db.sesiones.get(sesionId)];
  if (vivo(molde) && vivo(sesion)) await crearCara(sesion, molde);
});

/** Saca al acompañante del entreno: se borra lo apuntado para esa persona. */
export const quitarPareja = (sesionId: string) => orden(async () => {
  const [propia, ...otras] = await sesionesDelEntreno(sesionId);
  for (const o of otras) await borrarSesion(o.id);
  if (propia) await cambiarSesion(propia.id, { parejaId: null });
});
