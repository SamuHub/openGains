import { cuenta, e1rm, type OpcionesVolumen, pesoSerie, volumenSerie } from "./calculos";
import type { Ejercicio, Serie, Taxonomia } from "./tipos";

/** Un ejercicio dentro de una sesión, con sus series. Unidad mínima para todas las estadísticas. */
export interface Entrada {
  sesionId: string;
  fecha: number;
  ejercicio: Pick<Ejercicio, "id" | "registro" | "principal" | "secundarios" | "tipo">;
  series: Serie[];
}

/**
 * Grupos del radar de Gym › Progreso, en el orden de sus esquinas: el torso arriba y las piernas abajo.
 * El cuello no entra.
 */
export const GRUPOS_RADAR = [
  { id: "pecho", nombre: "Pecho", musculos: ["pecho", "serrato"] },
  { id: "hombros", nombre: "Hombros", musculos: ["deltoide_anterior", "deltoide_lateral", "deltoide_posterior", "manguito_rotador"] },
  { id: "brazos", nombre: "Brazos", musculos: ["biceps", "triceps", "antebrazo"] },
  { id: "piernas", nombre: "Piernas", musculos: ["gluteo", "gluteo_medio", "flexores_cadera", "aductores", "cuadriceps", "isquiotibiales", "gemelos", "soleo", "tibial"] },
  { id: "core", nombre: "Core", musculos: ["abdomen", "oblicuos"] },
  { id: "espalda", nombre: "Espalda", musculos: ["dorsal", "espalda_alta", "trapecio", "lumbar"] },
] as const;
export type GrupoRadar = (typeof GRUPOS_RADAR)[number]["id"];
const GRUPO_DE = new Map<string, GrupoRadar>(GRUPOS_RADAR.flatMap((g) => g.musculos.map((m) => [m, g.id] as const)));

/**
 * Series efectivas de un ejercicio en cada grupo del radar. Cada serie cuenta una vez por grupo:
 * 1 si algún músculo principal es del grupo y 0,5 si solo lo es algún secundario
 * (una sentadilla suma 1 a Piernas, no 1 por cuádriceps, otro por glúteo y medio por aductores).
 */
export function pesoPorGrupo(principal: readonly string[], secundarios: readonly string[]): Partial<Record<GrupoRadar, number>> {
  const out: Partial<Record<GrupoRadar, number>> = {};
  for (const m of secundarios) { const g = GRUPO_DE.get(m); if (g) out[g] = 0.5; }
  for (const m of principal) { const g = GRUPO_DE.get(m); if (g) out[g] = 1; }
  return out;
}

export interface DetalleMusculo { series: number; volumen: number; ejercicios: Record<string, number> }

export interface Agregado {
  sesiones: number;
  volumen: number;
  series: number;
  reps: number;
  /** Segundos registrados en ejercicios por tiempo (isométricos y cardio). */
  segundos: number;
  /** Series efectivas de fuerza por músculo (1 principal, 0,5 secundario). */
  musculos: Record<string, number>;
  detalle: Record<string, DetalleMusculo>;
  zonas: Record<string, number>;
  patrones: Record<string, number>;
  /** Series efectivas de fuerza por grupo del radar (`pesoPorGrupo`). */
  grupos: Partial<Record<GrupoRadar, number>>;
}

export function agregar(entradas: Entrada[], tax: Taxonomia, op?: OpcionesVolumen): Agregado {
  const a: Agregado = { sesiones: 0, volumen: 0, series: 0, reps: 0, segundos: 0, musculos: {}, detalle: {}, zonas: {}, patrones: {}, grupos: {} };
  const sesiones = new Set<string>();
  for (const { sesionId, ejercicio: e, series } of entradas) {
    for (const s of series) {
      if (!cuenta(s)) continue;
      sesiones.add(sesionId);
      const w = pesoSerie(s);
      a.series += w;
      a.reps += s.reps ?? 0;
      a.segundos += s.segundos ?? 0;
      const vol = volumenSerie(s, e, op);
      a.volumen += vol;
      // Los de movilidad de antes suman en los totales, pero no son trabajo de fuerza del músculo.
      if (e.tipo === "movilidad") continue;
      const sumar = (m: string, peso: number) => {
        a.musculos[m] = (a.musculos[m] ?? 0) + peso;
        const d = (a.detalle[m] ??= { series: 0, volumen: 0, ejercicios: {} });
        d.series += peso;
        d.volumen += vol * (peso / w);
        d.ejercicios[e.id] = (d.ejercicios[e.id] ?? 0) + peso;
        const info = tax.musculos[m];
        if (info) {
          a.zonas[info.zona] = (a.zonas[info.zona] ?? 0) + peso;
          if (info.patron) a.patrones[info.patron] = (a.patrones[info.patron] ?? 0) + peso;
        }
      };
      for (const m of e.principal) sumar(m, w);
      for (const m of e.secundarios) sumar(m, 0.5 * w);
      for (const [g, p] of Object.entries(pesoPorGrupo(e.principal, e.secundarios)) as [GrupoRadar, number][]) a.grupos[g] = (a.grupos[g] ?? 0) + p * w;
    }
  }
  a.sesiones = sesiones.size;
  return a;
}

/** Equilibrio tren superior / inferior a partir de las zonas (core y cuello no cuentan). */
export function superiorInferior(zonas: Record<string, number>) {
  return { superior: (zonas.torso_sup ?? 0) + (zonas.brazos ?? 0), inferior: zonas.tren_inf ?? 0 };
}

// ------------------------------------------------------------------------------ calendario

const DIA = 864e5;

/** Lunes 00:00 (hora local) de la semana de `t`. */
export function inicioSemana(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const dia = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - dia);
  return d.getTime();
}
export function finSemana(t: number): number {
  const d = new Date(inicioSemana(t));
  d.setDate(d.getDate() + 7);
  return d.getTime();
}
export function inicioMes(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
export function finMes(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
}
export const claveDia = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Racha de semanas seguidas cumpliendo el objetivo de días. La semana en curso suma si ya
 * lo cumple y no rompe la racha si todavía no (aún hay tiempo).
 */
export function rachaSemanas(fechas: number[], objetivoDias: number, ahora = Date.now()): number {
  const dias = new Map<number, Set<string>>();
  for (const f of fechas) {
    const s = inicioSemana(f);
    if (!dias.has(s)) dias.set(s, new Set());
    dias.get(s)!.add(claveDia(f));
  }
  const cumple = (s: number) => (dias.get(s)?.size ?? 0) >= objetivoDias;
  let semana = inicioSemana(ahora);
  let racha = cumple(semana) ? 1 : 0;
  for (;;) {
    semana = inicioSemana(semana - DIA);
    if (!cumple(semana)) break;
    racha++;
  }
  return racha;
}

/** Días distintos con entreno en [desde, hasta). */
export function diasConEntreno(fechas: number[], desde: number, hasta: number): number {
  return new Set(fechas.filter((f) => f >= desde && f < hasta).map(claveDia)).size;
}

// ------------------------------------------------------------------------------ músculos olvidados

/**
 * Músculos trabajados en las últimas `ventanaDias` pero no en los últimos `umbralDias`.
 * Devuelve [músculo, días desde la última vez], de más olvidado a menos.
 */
export function olvidados(ultimaVez: Record<string, number>, ahora: number, umbralDias = 8, ventanaDias = 56): [string, number][] {
  return Object.entries(ultimaVez)
    .map(([m, t]) => [m, Math.floor((ahora - t) / DIA)] as [string, number])
    .filter(([, d]) => d >= umbralDias && d <= ventanaDias)
    .sort((a, b) => b[1] - a[1]);
}

/** Última vez que se trabajó cada músculo como principal (series efectivas de fuerza). */
export function ultimaVezPorMusculo(entradas: Entrada[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { fecha, ejercicio, series } of entradas) {
    if (ejercicio.tipo !== "fuerza" || !series.some(cuenta)) continue;
    for (const m of ejercicio.principal) out[m] = Math.max(out[m] ?? 0, fecha);
  }
  return out;
}

// ------------------------------------------------------------------------------ evolución de un ejercicio

export interface PuntoEvolucion { fecha: number; e1rm: number; pesoMax: number; volumen: number; reps: number }

export function evolucion(sesiones: { fecha: number; series: Serie[] }[]): PuntoEvolucion[] {
  return sesiones
    .map(({ fecha, series }) => {
      const p: PuntoEvolucion = { fecha, e1rm: 0, pesoMax: 0, volumen: 0, reps: 0 };
      for (const s of series) {
        if (!cuenta(s)) continue;
        const kg = s.kg ?? 0, r = s.reps ?? 0;
        p.e1rm = Math.max(p.e1rm, e1rm(kg, r));
        p.pesoMax = Math.max(p.pesoMax, kg);
        p.volumen += kg * r;
        p.reps += r;
      }
      return p;
    })
    .filter((p) => p.reps > 0)
    .sort((a, b) => a.fecha - b.fecha);
}

/** Variación porcentual entre dos periodos; null si no hay base. */
export function variacion(actual: number, anterior: number): number | null {
  if (!anterior) return null;
  return (actual - anterior) / anterior;
}
