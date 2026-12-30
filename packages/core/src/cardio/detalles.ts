/**
 * Detalles propios de algunos deportes a mano, todos opcionales. Escalada: bloques encadenados por color con
 * la escala del rocódromo. Fútbol: partido o entreno, formato, resultado y goles. Con ellos salen las cifras de su página.
 */
import { fechaLocal } from "../plan";
import type { DeporteManual } from "./deportes";
import type { Actividad } from "./tipos";

export type ColorEscalada = "blanco" | "verde" | "amarillo" | "azul" | "morado" | "rojo" | "negro";

/** Escala del rocódromo, de más fácil a más difícil, con el grado de vía al que equivale cada color. */
export const COLORES_ESCALADA: readonly { color: ColorEscalada; nombre: string; grado: string }[] = [
  { color: "blanco", nombre: "Blanco", grado: "IV–V" },
  { color: "verde", nombre: "Verde", grado: "V–6a" },
  { color: "amarillo", nombre: "Amarillo", grado: "6a–6b" },
  { color: "azul", nombre: "Azul", grado: "6b–6c" },
  { color: "morado", nombre: "Morado", grado: "6c–7a" },
  { color: "rojo", nombre: "Rojo", grado: "7a–7b" },
  { color: "negro", nombre: "Negro", grado: "7b–8a" },
];
const ORDEN_COLOR = new Map(COLORES_ESCALADA.map((c, i) => [c.color, i]));

export interface DetalleEscalada {
  /** Bloques encadenados de cada color (solo los que tienen alguno). */
  bloques: Partial<Record<ColorEscalada, number>>;
}

export type ModoFutbol = "partido" | "entreno";
export type FormatoFutbol = "sala" | "7" | "11";
export type ResultadoFutbol = "ganado" | "empatado" | "perdido";
export const NOMBRE_MODO_FUTBOL: Record<ModoFutbol, string> = { partido: "Partido", entreno: "Entreno" };
export const NOMBRE_FORMATO_FUTBOL: Record<FormatoFutbol, string> = { sala: "Sala", 7: "Fútbol 7", 11: "Fútbol 11" };
export const NOMBRE_RESULTADO_FUTBOL: Record<ResultadoFutbol, string> = { ganado: "Ganado", empatado: "Empatado", perdido: "Perdido" };

export interface DetalleFutbol {
  modo?: ModoFutbol;
  formato?: FormatoFutbol;
  /** Solo en los partidos. */
  resultado?: ResultadoFutbol;
  goles?: number;
}

export type DetalleDeporte = DetalleEscalada | DetalleFutbol;

/** Deportes con detalles propios. */
export const tieneDetalle = (d: string): d is "bloque" | "futbol" => d === "bloque" || d === "futbol";

/** Topes de lo creíble en una sesión. */
const MAX_BLOQUES = 300;
const MAX_GOLES = 50;

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const entero = (x: unknown, max: number): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= max;
const opcional = (x: unknown, valores: readonly string[]) => x === undefined || (typeof x === "string" && valores.includes(x));

/** Forma de un detalle que llega por la sincronización. Sin detalle siempre vale; con él, solo en su deporte. */
export function detalleValido(deporte: unknown, d: unknown): boolean {
  if (d === undefined) return true;
  if (!esObjeto(d)) return false;
  if (deporte === "bloque") {
    const b = d.bloques;
    return Object.keys(d).every((k) => k === "bloques") && esObjeto(b)
      && Object.entries(b).every(([color, n]) => ORDEN_COLOR.has(color as ColorEscalada) && entero(n, MAX_BLOQUES));
  }
  if (deporte === "futbol") {
    return Object.keys(d).every((k) => ["modo", "formato", "resultado", "goles"].includes(k))
      && opcional(d.modo, ["partido", "entreno"]) && opcional(d.formato, ["sala", "7", "11"])
      && opcional(d.resultado, ["ganado", "empatado", "perdido"]) && (d.resultado === undefined || d.modo !== "entreno")
      && (d.goles === undefined || entero(d.goles, MAX_GOLES));
  }
  return false;
}

/**
 * Deja el detalle como se guarda: sin colores a cero, sin resultado en un entreno y sin nada que no sea de su deporte.
 * Devuelve undefined si no queda nada.
 */
export function limpiarDetalle(deporte: DeporteManual, d: DetalleDeporte | undefined): DetalleDeporte | undefined {
  if (!d || !tieneDetalle(deporte)) return undefined;
  if (deporte === "bloque") {
    const bloques: Partial<Record<ColorEscalada, number>> = {};
    for (const { color } of COLORES_ESCALADA) {
      const n = (d as DetalleEscalada).bloques?.[color];
      if (typeof n === "number" && n > 0) bloques[color] = Math.min(MAX_BLOQUES, Math.round(n));
    }
    return Object.keys(bloques).length ? { bloques } : undefined;
  }
  const f = d as DetalleFutbol;
  const out: DetalleFutbol = {};
  if (f.modo) out.modo = f.modo;
  if (f.formato) out.formato = f.formato;
  if (f.resultado && f.modo !== "entreno") out.resultado = f.resultado;
  if (typeof f.goles === "number" && f.goles > 0) out.goles = Math.min(MAX_GOLES, Math.round(f.goles));
  return Object.keys(out).length ? out : undefined;
}

type ConDetalle = Pick<Actividad, "deporte" | "inicio" | "duracion" | "detalle" | "borrado">;
const vivas = <T extends ConDetalle>(xs: readonly T[], deporte: DeporteManual) => xs.filter((a) => !a.borrado && a.deporte === deporte);

/** Bloques de una sesión de escalada, 0 sin detalle. */
export function bloquesSesion(a: Pick<Actividad, "detalle">): number {
  const b = (a.detalle as DetalleEscalada | undefined)?.bloques;
  return b ? Object.values(b).reduce((s, n) => s + (n ?? 0), 0) : 0;
}

/** Color más difícil encadenado en una sesión, null sin bloques. */
export function colorMaximo(a: Pick<Actividad, "detalle">): ColorEscalada | null {
  const b = (a.detalle as DetalleEscalada | undefined)?.bloques;
  let max: ColorEscalada | null = null;
  for (const { color } of COLORES_ESCALADA) if ((b?.[color] ?? 0) > 0) max = color;
  return max;
}

const masDificil = (a: ColorEscalada | null, b: ColorEscalada | null) =>
  a === null ? b : b === null ? a : ORDEN_COLOR.get(a)! >= ORDEN_COLOR.get(b)! ? a : b;

/** Color más difícil encadenado en un conjunto de sesiones de escalada, null sin bloques. */
export function colorMaximoDe(actividades: readonly ConDetalle[]): ColorEscalada | null {
  return vivas(actividades, "bloque").reduce<ColorEscalada | null>((max, a) => masDificil(max, colorMaximo(a)), null);
}

/** Bloques de cada color en todas las sesiones (la pirámide), en el orden de la escala y con los que están a cero. */
export function piramideEscalada(actividades: readonly ConDetalle[]): { color: ColorEscalada; bloques: number }[] {
  const lista = vivas(actividades, "bloque");
  return COLORES_ESCALADA.map(({ color }) => ({
    color, bloques: lista.reduce((s, a) => s + ((a.detalle as DetalleEscalada | undefined)?.bloques?.[color] ?? 0), 0),
  }));
}

export interface SesionEscalada {
  id: string;
  dia: string;
  bloques: number;
  maximo: ColorEscalada | null;
}

/** Las `n` últimas sesiones de escalada con bloques apuntados, de la más antigua a la más reciente. */
export function bloquesPorSesion(actividades: readonly (ConDetalle & Pick<Actividad, "id">)[], n = 12): SesionEscalada[] {
  return vivas(actividades, "bloque")
    .filter((a) => bloquesSesion(a) > 0)
    .sort((a, b) => a.inicio - b.inicio)
    .slice(-n)
    .map((a) => ({ id: a.id, dia: fechaLocal(new Date(a.inicio)), bloques: bloquesSesion(a), maximo: colorMaximo(a) }));
}

/** Mes local (AAAA-MM) de un instante en ms. */
export const mesLocal = (t: number) => fechaLocal(new Date(t)).slice(0, 7);

/** Meses (AAAA-MM) de los `n` últimos hasta el de `hoy` (AAAA-MM-DD), del más antiguo al actual. */
export function ultimosMeses(hoy: string, n: number): string[] {
  const [a, m] = hoy.split("-").map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(a, m - 1 - (n - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
}

export interface MesDeporte {
  mes: string;
  sesiones: number;
  /** Segundos. */
  tiempo: number;
}

/** Sesiones y tiempo de un deporte por mes, en los `n` últimos meses hasta `hoy` (los vacíos, a cero). */
export function mesesDeporte(actividades: readonly ConDetalle[], deporte: DeporteManual, hoy: string, n = 6): MesDeporte[] {
  const meses = ultimosMeses(hoy, n);
  const out = new Map(meses.map((mes) => [mes, { mes, sesiones: 0, tiempo: 0 }]));
  for (const a of vivas(actividades, deporte)) {
    const x = out.get(mesLocal(a.inicio));
    if (x) { x.sesiones++; x.tiempo += a.duracion; }
  }
  return [...out.values()];
}

export interface MesEscalada {
  mes: string;
  sesiones: number;
  bloques: number;
  maximo: ColorEscalada | null;
}

/** Por mes: sesiones, bloques y el color más difícil encadenado. */
export function mesesEscalada(actividades: readonly ConDetalle[], hoy: string, n = 6): MesEscalada[] {
  const meses = ultimosMeses(hoy, n);
  const out = new Map<string, MesEscalada>(meses.map((mes) => [mes, { mes, sesiones: 0, bloques: 0, maximo: null }]));
  for (const a of vivas(actividades, "bloque")) {
    const x = out.get(mesLocal(a.inicio));
    if (!x) continue;
    x.sesiones++;
    x.bloques += bloquesSesion(a);
    x.maximo = masDificil(x.maximo, colorMaximo(a));
  }
  return [...out.values()];
}

export interface ResumenFutbol {
  sesiones: number;
  partidos: number;
  entrenos: number;
  ganados: number;
  empatados: number;
  perdidos: number;
  goles: number;
  /** Segundos. */
  tiempo: number;
}

/** Totales de fútbol. Una sesión sin modo no cuenta como partido ni como entreno. */
export function resumenFutbol(actividades: readonly ConDetalle[]): ResumenFutbol {
  const r: ResumenFutbol = { sesiones: 0, partidos: 0, entrenos: 0, ganados: 0, empatados: 0, perdidos: 0, goles: 0, tiempo: 0 };
  for (const a of vivas(actividades, "futbol")) {
    const d = (a.detalle ?? {}) as DetalleFutbol;
    r.sesiones++;
    r.tiempo += a.duracion;
    if (d.modo === "partido") r.partidos++;
    if (d.modo === "entreno") r.entrenos++;
    if (d.resultado === "ganado") r.ganados++;
    if (d.resultado === "empatado") r.empatados++;
    if (d.resultado === "perdido") r.perdidos++;
    r.goles += d.goles ?? 0;
  }
  return r;
}
