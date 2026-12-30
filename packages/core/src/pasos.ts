/**
 * Pasos de Salud: pasos y distancia de cada día, la parte andada fuera de las actividades ya
 * registradas en OpenGains y su gasto. Todo es una estimación y así se presenta.
 */
import { fechaLocal } from "./plan";
import type { DiaSalud, MuestraLeida } from "./salud";

/** Día (AAAA-MM-DD) al que pertenece un instante: el local del móvil o, en la API, el de la zona del iPhone. */
export type DiaDe = (t: number) => string;
const diaLocal: DiaDe = (t) => fechaLocal(new Date(t));

/** Coste neto de andar: unas 0,5 kcal por kg y km (la mitad que correr, `KCAL_POR_KG_KM`). */
export const KCAL_POR_KG_KM_ANDAR = 0.5;
/** Zancada media, para los días con pasos y sin distancia. */
export const ZANCADA_M = 0.75;

export interface Franja { inicio: number; fin: number }
/** Actividad registrada en OpenGains (carrera, caminata, deporte a mano): su tiempo y sus metros ya tienen gasto propio. */
export interface ActividadRegistrada extends Franja { distancia: number }

export interface DiaPasos {
  dia: string;
  pasos: number;
  /** Distancia andando o corriendo que da Salud (0 si no la envía). */
  metros: number;
  /** Metros andados fuera de las actividades registradas: los que suman gasto. */
  metrosAndados: number;
}

const HORA = 3_600_000;

interface Trozo { fuente: string; hora: number; inicio: number; fin: number; valor: number }

/** Parte cada muestra en trozos de una hora como mucho, repartiendo el valor según el tiempo. */
function trozos(muestras: readonly MuestraLeida[]): Trozo[] {
  const r: Trozo[] = [];
  for (const m of muestras) {
    const dur = m.fin - m.inicio;
    if (dur <= 0) { r.push({ fuente: m.fuente, hora: Math.floor(m.inicio / HORA), inicio: m.inicio, fin: m.inicio, valor: m.valor }); continue; }
    for (let t = m.inicio; t < m.fin;) {
      const hora = Math.floor(t / HORA), fin = Math.min(m.fin, (hora + 1) * HORA);
      r.push({ fuente: m.fuente, hora, inicio: t, fin, valor: m.valor * ((fin - t) / dur) });
      t = fin;
    }
  }
  return r;
}

/**
 * Funde los orígenes como hace Salud, de forma aproximada: en cada hora vale el origen que más contó (el iPhone o
 * el reloj, nunca los dos sumados).
 */
function fundir(muestras: readonly MuestraLeida[]): Trozo[] {
  const porHora = new Map<number, Map<string, Trozo[]>>();
  for (const t of trozos(muestras)) {
    let fuentes = porHora.get(t.hora);
    if (!fuentes) porHora.set(t.hora, (fuentes = new Map()));
    const lista = fuentes.get(t.fuente);
    if (lista) lista.push(t);
    else fuentes.set(t.fuente, [t]);
  }
  const r: Trozo[] = [];
  for (const fuentes of porHora.values()) {
    let mejor: Trozo[] = [], suma = -1;
    for (const ts of fuentes.values()) {
      const s = ts.reduce((a, t) => a + t.valor, 0);
      if (s > suma) { mejor = ts; suma = s; }
    }
    r.push(...mejor);
  }
  return r;
}

/** Parte de un trozo que cae fuera de las actividades (de 0 a 1). */
function fraccionFuera(t: Trozo, actividades: readonly Franja[]): number {
  if (t.fin === t.inicio) return actividades.some((a) => t.inicio >= a.inicio && t.inicio < a.fin) ? 0 : 1;
  // Las actividades no se solapan entre sí casi nunca; si lo hacen, se recorta el solape para no restar dos veces.
  const tramos = actividades
    .map((a) => ({ inicio: Math.max(a.inicio, t.inicio), fin: Math.min(a.fin, t.fin) }))
    .filter((a) => a.fin > a.inicio)
    .sort((a, b) => a.inicio - b.inicio);
  let dentro = 0, hasta = t.inicio;
  for (const a of tramos) {
    const desde = Math.max(a.inicio, hasta);
    if (a.fin > desde) { dentro += a.fin - desde; hasta = a.fin; }
  }
  return 1 - dentro / (t.fin - t.inicio);
}

interface Serie { total: number; fuera: number; hayDatos: boolean }

/** Total de un tipo en un día (el resumen diario de Salud si lo hay) y la parte fuera de las actividades. */
function serieDelDia(dia: string, crudos: readonly Trozo[], diarios: readonly MuestraLeida[], actividades: readonly ActividadRegistrada[], diaDe: DiaDe): Serie {
  const delDia = crudos.filter((t) => diaDe(t.inicio) === dia);
  const crudo = delDia.reduce((a, t) => a + t.valor, 0);
  const diario = diarios.filter((m) => diaDe(m.inicio) === dia).reduce((a, m) => Math.max(a, m.valor), -1);
  const hayCrudo = delDia.length > 0;
  if (!hayCrudo && diario < 0) return { total: 0, fuera: 0, hayDatos: false };
  const total = Math.max(crudo, diario);
  if (hayCrudo) {
    const fuera = delDia.reduce((a, t) => a + t.valor * fraccionFuera(t, actividades), 0);
    // Lo que el resumen diario cuenta de más (horas sin muestras sueltas) se toma como andado fuera.
    return { total, fuera: fuera + (total - crudo), hayDatos: true };
  }
  // Solo el resumen del día: se le resta la distancia de las actividades de ese día.
  const registrada = actividades.filter((a) => diaDe(a.inicio) === dia).reduce((s, a) => s + a.distancia, 0);
  return { total, fuera: Math.max(0, total - registrada), hayDatos: true };
}

/**
 * Pasos, distancia y metros andados fuera de las actividades de cada día pedido. Un día sin datos de Salud no sale:
 * no es un día sin andar, sino uno que el iPhone aún no ha enviado.
 */
export function pasosPorDia(muestras: readonly MuestraLeida[], actividades: readonly ActividadRegistrada[], dias: readonly string[], diaDe: DiaDe = diaLocal): DiaPasos[] {
  const de = (tipo: MuestraLeida["tipo"]) => {
    const m = muestras.filter((x) => x.tipo === tipo);
    return { crudos: fundir(m.filter((x) => !x.diario)), diarios: m.filter((x) => x.diario) };
  };
  const pasos = de("pasos"), metros = de("metros");
  // Para los días sin distancia, los pasos con la zancada media.
  const pasosEnMetros = {
    crudos: pasos.crudos.map((t) => ({ ...t, valor: t.valor * ZANCADA_M })),
    diarios: pasos.diarios.map((m) => ({ ...m, valor: m.valor * ZANCADA_M })),
  };
  const r: DiaPasos[] = [];
  for (const dia of dias) {
    const p = serieDelDia(dia, pasos.crudos, pasos.diarios, actividades, diaDe);
    const m = serieDelDia(dia, metros.crudos, metros.diarios, actividades, diaDe);
    if (!p.hayDatos && !m.hayDatos) continue;
    const andado = m.hayDatos && m.total > 0 ? m.fuera : serieDelDia(dia, pasosEnMetros.crudos, pasosEnMetros.diarios, actividades, diaDe).fuera;
    r.push({ dia, pasos: Math.round(p.total), metros: m.total, metrosAndados: andado });
  }
  return r;
}

/**
 * Totales de cada día con datos (pasos, metros y pisos), con las mismas reglas que `pasosPorDia` pero sin restar
 * actividades: lo que guarda la API para leer meses de una vez. Agrupa en una pasada (no día a día) porque recibe
 * todas las muestras de un periodo largo.
 */
export function totalesPorDia(muestras: readonly MuestraLeida[], diaDe: DiaDe = diaLocal): DiaSalud[] {
  const total = (tipo: MuestraLeida["tipo"]) => {
    const m = muestras.filter((x) => x.tipo === tipo);
    const crudo = new Map<string, number>(), diario = new Map<string, number>();
    for (const t of fundir(m.filter((x) => !x.diario))) { const d = diaDe(t.inicio); crudo.set(d, (crudo.get(d) ?? 0) + t.valor); }
    for (const x of m.filter((x) => x.diario)) { const d = diaDe(x.inicio); diario.set(d, Math.max(diario.get(d) ?? 0, x.valor)); }
    const r = new Map<string, number>();
    for (const d of new Set([...crudo.keys(), ...diario.keys()])) r.set(d, Math.max(crudo.get(d) ?? 0, diario.get(d) ?? 0));
    return r;
  };
  const pasos = total("pasos"), metros = total("metros"), pisos = total("pisos");
  return [...new Set([...pasos.keys(), ...metros.keys(), ...pisos.keys()])].sort().map((dia) => ({
    dia, pasos: Math.round(pasos.get(dia) ?? 0), metros: Math.round(metros.get(dia) ?? 0), pisos: pisos.has(dia) ? Math.round(pisos.get(dia)!) : null,
  }));
}

/** Pasos de cada hora local (0 a 23) de un día, con los orígenes fundidos como en el total. */
export function pasosPorHora(muestras: readonly MuestraLeida[], dia: string): number[] {
  const horas = Array.from({ length: 24 }, () => 0);
  for (const t of fundir(muestras.filter((x) => x.tipo === "pasos" && !x.diario))) {
    const d = new Date(t.inicio);
    if (fechaLocal(d) === dia) horas[d.getHours()]! += t.valor;
  }
  return horas.map(Math.round);
}

/** Gasto neto de lo andado. */
export function gastoAndar(metros: number, pesoKg: number): number {
  if (!(metros > 0) || !(pesoKg > 0)) return 0;
  return KCAL_POR_KG_KM_ANDAR * pesoKg * (metros / 1000);
}
