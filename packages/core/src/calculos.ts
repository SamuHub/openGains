import type { Ejercicio, Serie } from "./tipos";

/** 1RM estimado con la fórmula de Epley: kg × (1 + reps / 30). Con 1 rep es el propio peso. */
export function e1rm(kg: number, reps: number): number {
  if (kg <= 0 || reps <= 0) return 0;
  if (reps === 1) return kg;
  return kg * (1 + reps / 30);
}

export interface OpcionesVolumen {
  /** Peso corporal del usuario en kg (para ejercicios con peso corporal, lastre o asistencia). */
  pesoCorporal?: number | null;
  /** Porcentaje del peso corporal que cuenta en ejercicios sin carga externa (0–1). Por defecto 0. */
  pctPesoCorporal?: number;
}

/** Kilos efectivos de una serie según el tipo de registro del ejercicio. */
export function kgEfectivos(serie: Pick<Serie, "kg">, ej: Pick<Ejercicio, "registro">, op: OpcionesVolumen = {}): number {
  const pc = (op.pesoCorporal ?? 0) * (op.pctPesoCorporal ?? 0);
  const kg = serie.kg ?? 0;
  switch (ej.registro) {
    case "peso_reps": return kg;
    case "reps": return pc;
    case "lastre": return pc + kg;
    case "asistencia": return Math.max(0, pc - kg);
    default: return 0;
  }
}

/** ¿Cuenta para volumen y series? Solo series hechas y que no sean de calentamiento. */
export function cuenta(serie: Pick<Serie, "hecha" | "tipo" | "borrado">): boolean {
  return serie.hecha === 1 && serie.tipo !== "calentamiento" && !serie.borrado;
}

/** Peso de una serie en el recuento: 0,5 por lado si se registra izquierda y derecha. */
export const pesoSerie = (s: Pick<Serie, "lado">) => (s.lado ? 0.5 : 1);

/** Volumen de una serie = kg × reps (0 si es calentamiento o no está hecha). */
export function volumenSerie(serie: Serie, ej: Pick<Ejercicio, "registro">, op?: OpcionesVolumen): number {
  if (!cuenta(serie)) return 0;
  return kgEfectivos(serie, ej, op) * (serie.reps ?? 0);
}

export interface Totales {
  volumen: number;
  series: number;
  reps: number;
  segundos: number;
  /** Series efectivas por músculo canónico: 1 si es principal, 0,5 si es secundario. */
  musculos: Record<string, number>;
}

export function totales(
  entradas: { ejercicio: Pick<Ejercicio, "registro" | "principal" | "secundarios">; series: Serie[] }[],
  op?: OpcionesVolumen,
): Totales {
  const t: Totales = { volumen: 0, series: 0, reps: 0, segundos: 0, musculos: {} };
  for (const { ejercicio, series } of entradas) {
    for (const s of series) {
      if (!cuenta(s)) continue;
      const w = pesoSerie(s);
      t.series += w;
      t.reps += s.reps ?? 0;
      t.segundos += s.segundos ?? 0;
      t.volumen += volumenSerie(s, ejercicio, op);
      for (const m of ejercicio.principal) t.musculos[m] = (t.musculos[m] ?? 0) + w;
      for (const m of ejercicio.secundarios) t.musculos[m] = (t.musculos[m] ?? 0) + 0.5 * w;
    }
  }
  return t;
}

// ------------------------------------------------------------------------------ récords

export interface Records {
  pesoMax: number;
  e1rm: number;
  /** Mejor serie = la de mayor 1RM estimado. */
  mejorSerie: { kg: number; reps: number } | null;
  /** Máximo de reps conseguido con cada peso (clave: kg). */
  repsPorPeso: Record<string, number>;
  volumenSesion: number;
  /** Mejor peso para 1, 3, 5 y 10 reps (o más). */
  rm: Record<1 | 3 | 5 | 10, number>;
}

export const recordsVacios = (): Records => ({
  pesoMax: 0, e1rm: 0, mejorSerie: null, repsPorPeso: {}, volumenSesion: 0, rm: { 1: 0, 3: 0, 5: 0, 10: 0 },
});

export type TipoRecord = "pesoMax" | "e1rm" | "repsConPeso" | "rm";

/** Récords que bate una serie frente a los anteriores. Solo series con peso y reps. */
export function recordsDeSerie(s: Pick<Serie, "kg" | "reps" | "tipo" | "hecha">, previos: Records): TipoRecord[] {
  const kg = s.kg ?? 0, reps = s.reps ?? 0;
  if (s.tipo === "calentamiento" || s.hecha !== 1 || kg <= 0 || reps <= 0) return [];
  const out: TipoRecord[] = [];
  if (kg > previos.pesoMax) out.push("pesoMax");
  if (e1rm(kg, reps) > previos.e1rm + 1e-9) out.push("e1rm");
  const prevReps = previos.repsPorPeso[String(kg)];
  if (prevReps !== undefined && reps > prevReps) out.push("repsConPeso");
  for (const n of [1, 3, 5, 10] as const) if (reps >= n && kg > previos.rm[n]) { out.push("rm"); break; }
  // Primera vez con un ejercicio: no se anuncia nada (todo sería récord).
  return previos.pesoMax === 0 ? [] : out;
}

/** Acumula una serie en los récords (muta y devuelve el objeto). */
export function acumular(r: Records, s: Pick<Serie, "kg" | "reps" | "tipo" | "hecha">): Records {
  const kg = s.kg ?? 0, reps = s.reps ?? 0;
  if (s.tipo === "calentamiento" || s.hecha !== 1 || kg <= 0 || reps <= 0) return r;
  r.pesoMax = Math.max(r.pesoMax, kg);
  const est = e1rm(kg, reps);
  if (est > r.e1rm) { r.e1rm = est; r.mejorSerie = { kg, reps }; }
  const k = String(kg);
  r.repsPorPeso[k] = Math.max(r.repsPorPeso[k] ?? 0, reps);
  for (const n of [1, 3, 5, 10] as const) if (reps >= n) r.rm[n] = Math.max(r.rm[n], kg);
  return r;
}

/** Récords de un ejercicio a partir de sus series agrupadas por sesión. */
export function calcularRecords(sesiones: Serie[][]): Records {
  const r = recordsVacios();
  for (const series of sesiones) {
    let vol = 0;
    for (const s of series) {
      if (!cuenta(s)) continue;
      acumular(r, s);
      vol += (s.kg ?? 0) * (s.reps ?? 0);
    }
    r.volumenSesion = Math.max(r.volumenSesion, vol);
  }
  return r;
}

// ------------------------------------------------------------------------------ valores previos

export interface ValorPrevio { kg: number | null; reps: number | null; segundos: number | null; metros: number | null; respiraciones?: number | null; tipo: Serie["tipo"] }

/**
 * Valores para precargar la serie n-ésima a partir de la última sesión con ese ejercicio.
 * Se emparejan por posición entre series del mismo tipo (calentamiento con calentamiento, efectivas con efectivas).
 */
export function previoPara(anteriores: Serie[], tipo: Serie["tipo"], indiceDelTipo: number): ValorPrevio | null {
  const esCal = tipo === "calentamiento";
  const mismas = anteriores
    .filter((s) => s.hecha === 1 && !s.borrado && (s.tipo === "calentamiento") === esCal)
    .sort((a, b) => a.orden - b.orden);
  const s = mismas[indiceDelTipo] ?? mismas[mismas.length - 1];
  return s ? { kg: s.kg, reps: s.reps, segundos: s.segundos, metros: s.metros, respiraciones: s.respiraciones ?? null, tipo: s.tipo } : null;
}
