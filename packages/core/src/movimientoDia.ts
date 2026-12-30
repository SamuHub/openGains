/**
 * Movimiento (sin reloj): objetivo propio de pasos, rachas, pasos por horas y la cuadrícula del año, a
 * partir de los totales por día de la API (`DiaSalud`). Los pasos por horas de hoy están en `pasos.ts` (`pasosPorHora`).
 */
import { semanaDe, sumarDias } from "./comida";
import type { DiaSalud } from "./salud";

type ConPasos = Pick<DiaSalud, "dia" | "pasos">;

/**
 * Objetivo de pasos: la mediana de los últimos 30 días con datos (sin hoy, que aún no ha terminado), redondeada a 500
 * y de 1000 como poco. null con menos de 3 días: aún no se sabe cuánto anda la persona.
 */
export function objetivoPasos(dias: readonly ConPasos[], hoy: string): number | null {
  const desde = sumarDias(hoy, -30);
  const v = dias.filter((d) => d.dia >= desde && d.dia < hoy && d.pasos > 0).map((d) => d.pasos).sort((a, b) => a - b);
  if (v.length < 3) return null;
  const mitad = v.length / 2;
  const mediana = v.length % 2 ? v[Math.floor(mitad)]! : (v[mitad - 1]! + v[mitad]!) / 2;
  return Math.max(1000, Math.round(mediana / 500) * 500);
}

/** Días seguidos llegando al objetivo hasta hoy (hoy cuenta si ya llegó; si no, la racha sigue desde ayer) y la mejor. */
export function rachasPasos(dias: readonly ConPasos[], objetivo: number, hoy: string): { actual: number; mejor: number } {
  const cumplidos = new Set(dias.filter((d) => d.pasos >= objetivo).map((d) => d.dia));
  let dia = cumplidos.has(hoy) ? hoy : sumarDias(hoy, -1), actual = 0;
  while (cumplidos.has(dia)) { actual++; dia = sumarDias(dia, -1); }
  let mejor = 0, seguidos = 0, previo = "";
  for (const d of [...cumplidos].sort()) {
    seguidos = previo && sumarDias(previo, 1) === d ? seguidos + 1 : 1;
    mejor = Math.max(mejor, seguidos);
    previo = d;
  }
  return { actual, mejor };
}

export interface CeldaAnual {
  dia: string;
  /** null: día futuro o sin datos de Salud. */
  pasos: number | null;
  /** 0 sin datos; 1, 2 y 3 de menos a más (por debajo del objetivo); 4 con el objetivo cumplido. */
  nivel: 0 | 1 | 2 | 3 | 4;
  futuro: boolean;
}

/**
 * Cuadrícula del año: `semanas` columnas de lunes a domingo hasta la semana de `hoy`. Sin objetivo, los niveles se
 * reparten por tercios del día con más pasos y ninguno llega al 4.
 */
export function cuadriculaAnual(dias: readonly ConPasos[], objetivo: number | null, hoy: string, semanas = 53): CeldaAnual[][] {
  const porDia = new Map(dias.map((d) => [d.dia, d.pasos]));
  const tope = objetivo ?? Math.max(1, ...dias.map((d) => d.pasos));
  const nivel = (p: number): CeldaAnual["nivel"] => {
    if (objetivo !== null && p >= objetivo) return 4;
    const f = p / tope;
    return f < 1 / 3 ? 1 : f < 2 / 3 ? 2 : 3;
  };
  const lunes = sumarDias(semanaDe(hoy)[0]!, -7 * (semanas - 1));
  return Array.from({ length: semanas }, (_, s) => semanaDe(sumarDias(lunes, 7 * s)).map((dia) => {
    const futuro = dia > hoy;
    const p = futuro ? undefined : porDia.get(dia);
    return { dia, pasos: p ?? null, nivel: p === undefined ? 0 : nivel(p), futuro };
  }));
}

/** Media de pasos de los días con datos entre `desde` y `hasta` (incluidos); null sin ninguno. */
export function mediaPasos(dias: readonly ConPasos[], desde: string, hasta: string): number | null {
  const v = dias.filter((d) => d.dia >= desde && d.dia <= hasta);
  return v.length ? v.reduce((s, d) => s + d.pasos, 0) / v.length : null;
}
