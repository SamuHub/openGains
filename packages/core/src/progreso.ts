/**
 * Calendario y Progreso de la comida: lo que no depende de la pantalla.
 * Un día sin comidas no es un día de cero calorías: no se pinta ni cuenta.
 */
import { semanaDe, sumarDias } from "./comida";

export type EstadoDia = "sin-datos" | "sin-objetivo" | "dentro" | "fuera";

/** Estado de un día frente a su objetivo de calorías con la tolerancia del servicio (0,10 = ±10 %). */
export function estadoDia(kcal: number | null, objetivo: number | null, tolerancia: number): EstadoDia {
  if (kcal === null) return "sin-datos";
  if (!objetivo || objetivo <= 0) return "sin-objetivo";
  return Math.abs(kcal - objetivo) <= objetivo * tolerancia ? "dentro" : "fuera";
}

/** Semanas (de lunes a domingo) que cubren el mes de `dia`; los días de otros meses son null. */
export function semanasDelMes(dia: string): (string | null)[][] {
  const mes = dia.slice(0, 7);
  const semanas: (string | null)[][] = [];
  for (let lunes = semanaDe(`${mes}-01`)[0]!; lunes.slice(0, 7) <= mes; lunes = sumarDias(lunes, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => { const d = sumarDias(lunes, i); return d.slice(0, 7) === mes ? d : null; }));
  }
  return semanas;
}

/** Primer día del mes anterior (-1) o siguiente (+1). */
export function otroMes(dia: string, n: -1 | 1): string {
  const [a, m] = dia.split("-").map(Number) as [number, number];
  const t = new Date(Date.UTC(a, m - 1 + n, 1));
  return t.toISOString().slice(0, 10);
}

/** Último día del mes y cuántos días tiene. */
export function finDeMes(dia: string): { fin: string; dias: number } {
  const fin = sumarDias(otroMes(dia, 1), -1);
  return { fin, dias: Number(fin.slice(8)) };
}

/** Periodos de Progreso (PROGRESS.md §4), en días. */
export const PERIODOS = [["7", "7 días"], ["30", "30 días"], ["90", "3 meses"], ["365", "1 año"]] as const;
export type Periodo = (typeof PERIODOS)[number][0];

/** Cada día del periodo, del más antiguo a `fin`, con su valor o null si no hay datos. */
export function serieDiaria<T extends { day: string }>(fin: string, dias: number, datos: T[]): { dia: string; dato: T | null }[] {
  const porDia = new Map(datos.map((d) => [d.day, d]));
  return Array.from({ length: dias }, (_, i) => { const dia = sumarDias(fin, i - dias + 1); return { dia, dato: porDia.get(dia) ?? null }; });
}

/** Reparto de la energía entre macros (4, 4 y 9 kcal/g), en porcentajes enteros que suman 100; null sin datos. */
export function repartoEnergia(proteina: number, hidratos: number, grasa: number): { proteina: number; hidratos: number; grasa: number } | null {
  const e = [proteina * 4, hidratos * 4, grasa * 9];
  const total = e[0]! + e[1]! + e[2]!;
  if (!(total > 0)) return null;
  // Mayor resto: los enteros suman 100 exactos.
  const exactos = e.map((x) => (x * 100) / total);
  const enteros = exactos.map(Math.floor);
  const orden = exactos.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < 100 - enteros.reduce((a, b) => a + b, 0); k++) enteros[orden[k]![1]]! += 1;
  return { proteina: enteros[0]!, hidratos: enteros[1]!, grasa: enteros[2]! };
}

export interface Barra { dia: string; valor: number | null; objetivo: number | null }

/**
 * Medias por semana (desde el lunes) para periodos largos: solo cuentan los días con registro, así que una semana
 * sin ninguno queda vacía en vez de bajar a cero.
 */
export function mediasSemanales(barras: Barra[]): Barra[] {
  const grupos = new Map<string, Barra[]>();
  for (const b of barras) {
    const lunes = semanaDe(b.dia)[0]!;
    grupos.set(lunes, [...(grupos.get(lunes) ?? []), b]);
  }
  const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return [...grupos].map(([dia, bs]) => {
    const con = bs.filter((b) => b.valor !== null);
    return { dia, valor: media(con.map((b) => b.valor!)), objetivo: media(con.map((b) => b.objetivo).filter((o): o is number => o !== null)) };
  });
}
