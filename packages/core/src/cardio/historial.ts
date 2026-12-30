import { fechaLocal } from "../plan";
import { semanaDe, sumarDias } from "../comida";
import { DISTANCIAS_MARCA, type Marca } from "./parciales";
import type { Actividad, Deporte } from "./tipos";

export function resumenCardio(actividades: readonly Actividad[]) {
  return actividades.reduce((r, a) => ({
    distancia: r.distancia + a.distancia,
    enMovimiento: r.enMovimiento + a.enMovimiento,
    desnivel: r.desnivel + a.desnivel,
    kcal: r.kcal + (a.kcal ?? 0),
  }), { distancia: 0, enMovimiento: 0, desnivel: 0, kcal: 0 });
}

export function semanaCardio(actividades: readonly Actividad[], hoy: string) {
  const dias = semanaDe(hoy);
  return resumenCardio(actividades.filter((a) => {
    const dia = fechaLocal(new Date(a.inicio));
    return dia >= dias[0]! && dia <= hoy;
  }));
}

/** Una racha sigue vigente durante el día de hoy aunque todavía quede por salir. */
export function rachaCardio(dias: ReadonlySet<string>, hoy: string) {
  let dia = dias.has(hoy) ? hoy : sumarDias(hoy, -1);
  let total = 0;
  while (dias.has(dia)) { total++; dia = sumarDias(dia, -1); }
  return total;
}

interface RecordCardio extends Marca { actividadId: string; deporte: Deporte }

/** Mejores tiempos por deporte y los récords que se batieron el día de cada actividad. */
export function recordsCardio(actividades: readonly Actividad[]) {
  const mejores = new Map<Deporte, Map<number, RecordCardio>>();
  const porActividad = new Map<string, Set<number>>();
  const ordenadas = [...actividades].sort((a, b) => a.inicio - b.inicio || a.id.localeCompare(b.id));
  for (const a of ordenadas) {
    for (const m of a.mejoresMarcas) {
      if (!m || !DISTANCIAS_MARCA.some((d) => d === m.distancia) || !Number.isFinite(m.segundos) || m.segundos <= 0) continue;
      const porDeporte = mejores.get(a.deporte) ?? mejores.set(a.deporte, new Map()).get(a.deporte)!;
      const anterior = porDeporte.get(m.distancia);
      if (anterior && anterior.segundos <= m.segundos) continue;
      porDeporte.set(m.distancia, { ...m, actividadId: a.id, deporte: a.deporte });
      const marcas = porActividad.get(a.id) ?? new Set<number>();
      marcas.add(m.distancia);
      porActividad.set(a.id, marcas);
    }
  }
  const actuales = [...mejores.values()].flatMap((m) => [...m.values()].sort((a, b) => a.distancia - b.distancia));
  return { actuales, porActividad };
}

export interface SemanaCardio {
  /** Lunes de la semana (AAAA-MM-DD). */
  lunes: string;
  distancia: number;
  enMovimiento: number;
  /** Segundos por km de las carreras de la semana; null si no hubo carreras. */
  ritmoCarrera: number | null;
}

/** Las `n` últimas semanas (de lunes a domingo, la de hoy la última) con su distancia, tiempo y ritmo medio de carrera. */
export function semanasCardio(actividades: readonly Actividad[], hoy: string, n = 12): SemanaCardio[] {
  const lunesHoy = semanaDe(hoy)[0]!;
  const semanas = Array.from({ length: n }, (_, i) => sumarDias(lunesHoy, (i - n + 1) * 7));
  const porLunes = new Map(semanas.map((l) => [l, { distancia: 0, enMovimiento: 0, mCarrera: 0, sCarrera: 0 }]));
  for (const a of actividades) {
    const s = porLunes.get(semanaDe(fechaLocal(new Date(a.inicio)))[0]!);
    if (!s) continue;
    s.distancia += a.distancia;
    s.enMovimiento += a.enMovimiento;
    if (a.deporte === "carrera") { s.mCarrera += a.distancia; s.sCarrera += a.enMovimiento; }
  }
  return semanas.map((lunes) => {
    const s = porLunes.get(lunes)!;
    return { lunes, distancia: s.distancia, enMovimiento: s.enMovimiento, ritmoCarrera: s.mCarrera > 0 ? s.sCarrera * 1000 / s.mCarrera : null };
  });
}

/** Pestañas de Actividad con actividades: Correr lleva lo del GPS (grabado o importado) y Deportes lo apuntado a mano. */
export type PestanaActividad = "correr" | "deportes";
export const pestanaDeActividad = (a: Pick<Actividad, "fuente">): PestanaActividad => (a.fuente === "manual" ? "deportes" : "correr");

export interface SemanaDeportes {
  sesiones: number;
  /** Segundos. */
  tiempo: number;
  /** Suma de las kcal guardadas; null si ninguna sesión las tiene (sin peso al registrar). */
  kcal: number | null;
}

/** Deportes a mano de la semana de `hoy` (de lunes a hoy). */
export function semanaDeportes(actividades: readonly Actividad[], hoy: string): SemanaDeportes {
  const lunes = semanaDe(hoy)[0]!;
  const r: SemanaDeportes = { sesiones: 0, tiempo: 0, kcal: null };
  for (const a of actividades) {
    const dia = fechaLocal(new Date(a.inicio));
    if (a.borrado || a.fuente !== "manual" || dia < lunes || dia > hoy) continue;
    r.sesiones++;
    r.tiempo += a.duracion;
    if (a.kcal !== null) r.kcal = (r.kcal ?? 0) + a.kcal;
  }
  return r;
}

export interface UsoDeporte {
  deporte: Deporte;
  /** Sesiones en el periodo (90 días por defecto) y en los últimos 30 días, con su tiempo en segundos. */
  sesiones: number;
  sesionesMes: number;
  tiempoMes: number;
  /** Inicio de la última sesión, en ms. */
  ultima: number;
}

/** Deportes a mano hechos en los últimos `dias` días hasta `hoy`, de más a menos sesiones (y, a igualdad, el más reciente). */
export function deportesHechos(actividades: readonly Actividad[], hoy: string, dias = 90): UsoDeporte[] {
  const desde = sumarDias(hoy, -(dias - 1)), desdeMes = sumarDias(hoy, -29);
  const uso = new Map<Deporte, UsoDeporte>();
  for (const a of actividades) {
    const dia = fechaLocal(new Date(a.inicio));
    if (a.borrado || a.fuente !== "manual" || dia < desde || dia > hoy) continue;
    const u = uso.get(a.deporte) ?? { deporte: a.deporte, sesiones: 0, sesionesMes: 0, tiempoMes: 0, ultima: 0 };
    u.sesiones++;
    if (dia >= desdeMes) { u.sesionesMes++; u.tiempoMes += a.duracion; }
    u.ultima = Math.max(u.ultima, a.inicio);
    uso.set(a.deporte, u);
  }
  return [...uso.values()].sort((a, b) => b.sesiones - a.sesiones || b.ultima - a.ultima);
}
