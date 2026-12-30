/**
 * Energía: basal, gasto del entreno y del cardio, balance del día y gasto real adaptativo.
 * Todo es una estimación y así se presenta; nunca cambia los objetivos por su cuenta.
 */

export type Ecuacion = "male" | "female";

/** Reposo con Mifflin–St Jeor, igual que el onboarding del servicio. */
export function basal({ pesoKg, alturaCm, edad, ecuacion }: { pesoKg: number; alturaCm: number; edad: number; ecuacion: Ecuacion }): number {
  return 10 * pesoKg + 6.25 * alturaCm - 5 * edad + (ecuacion === "male" ? 5 : -161);
}

/**
 * Factor del día sin contar el ejercicio: el entreno y el cardio se suman aparte, así que la vida diaria se toma
 * sedentaria (1,2, el primer factor del onboarding) para no contar el ejercicio dos veces.
 */
export const FACTOR_SIN_EJERCICIO = 1.2;

/** MET de referencia (Compendium of Physical Activities): fuerza a intensidad media y movilidad o estiramientos. */
export const MET = { fuerza: 5, movilidad: 2.5 } as const;

/**
 * Gasto añadido por un entreno: (MET − 1) × kg × horas. Se resta el MET de reposo (1) porque ese tiempo ya lo cuenta
 * el basal.
 */
export function gastoEntreno(tipo: keyof typeof MET, minutos: number, pesoKg: number): number {
  if (!(minutos > 0) || !(pesoKg > 0)) return 0;
  return (MET[tipo] - 1) * pesoKg * (minutos / 60);
}

/** Gasto de correr o andar rápido: unas 1 kcal por kg y km (el coste de la carrera apenas depende del ritmo). */
export const KCAL_POR_KG_KM = 1;

export function gastoCardio(km: number, pesoKg: number): number {
  if (!(km > 0) || !(pesoKg > 0)) return 0;
  return KCAL_POR_KG_KM * pesoKg * km;
}

/** Digestión de la comida (efecto térmico): una décima parte del basal, aparte de lo que se mueve uno. */
export const FACTOR_DIGESTION = 0.1;

export interface GastoDia {
  basal: number;
  /** Lo que no es ejercicio: del 20 al 50 % del basal según el día a día o, con pasos, la digestión (10 %) y lo que añada el trabajo. */
  vidaDiaria: number;
  /** Lo andado fuera de las actividades, con los pasos de Salud (null sin ellos). */
  andar: number | null;
  entreno: number;
  cardio: number;
  total: number;
}

/**
 * Gasto estimado de un día: basal, vida diaria sin ejercicio y lo añadido por el entreno y el cardio. Con los pasos
 * de Salud, la vida diaria deja de ser un factor fijo: es la digestión más lo que se ha andado de verdad.
 */
export function gastoDia({ basal: b, entreno = 0, cardio = 0, andar = null, vida = FACTOR_SIN_EJERCICIO - 1 }: {
  basal: number; entreno?: number; cardio?: number; andar?: number | null;
  /** Vida diaria sin entrenar del plan: 0,2 sentado, 0,35 de pie, 0,5 con trabajo físico. */
  vida?: number;
}): GastoDia {
  // Con pasos, lo andado sustituye a la parte sedentaria; lo que el trabajo añade sobre estar sentado se mantiene.
  const vidaDiaria = b * (andar === null ? vida : FACTOR_DIGESTION + Math.max(0, vida - (FACTOR_SIN_EJERCICIO - 1)));
  return { basal: b, vidaDiaria, andar, entreno, cardio, total: b + vidaDiaria + (andar ?? 0) + entreno + cardio };
}

/** Balance del día: positivo si se ha comido más de lo gastado. */
export const balance = (comido: number, gasto: number) => comido - gasto;

/** Energía de un kilo de cambio de peso (mezcla de grasa y magro): unas 7.700 kcal. */
export const KCAL_POR_KG = 7700;

export interface PuntoPeso { dia: string; kg: number }
export interface DiaComido { dia: string; kcal: number }

const diaNum = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;

/** Pendiente de la recta de mínimos cuadrados del peso, en kg por día (null con menos de dos días distintos). */
export function tendenciaPeso(medidas: readonly PuntoPeso[]): number | null {
  if (medidas.length < 2) return null;
  const xs = medidas.map((m) => diaNum(m.dia)), ys = medidas.map((m) => m.kg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i]! - my); den += (x - mx) ** 2; });
  return den === 0 ? null : num / den;
}

/** Mínimos para fiarse del gasto adaptativo: dos semanas, la mayoría de días registrados y varias pesadas. */
export const MINIMOS_ADAPTATIVO = { dias: 14, diasComidos: 10, pesadas: 3 } as const;

export type GastoAdaptativo =
  | { ok: true; kcal: number; mediaComida: number; kgPorSemana: number; dias: number }
  | { ok: false; falta: "dias" | "comidas" | "pesadas" };

/**
 * Gasto real a partir de lo comido y del cambio en la tendencia del peso: media comida − (kg/día × 7.700). Solo
 * cuentan los días con comidas registradas (un día sin registro no es un día sin comer).
 */
export function gastoAdaptativo(comidas: readonly DiaComido[], pesos: readonly PuntoPeso[], desde: string, hasta: string): GastoAdaptativo {
  const dias = diaNum(hasta) - diaNum(desde) + 1;
  if (dias < MINIMOS_ADAPTATIVO.dias) return { ok: false, falta: "dias" };
  const enRango = <T extends { dia: string }>(xs: readonly T[]) => xs.filter((x) => x.dia >= desde && x.dia <= hasta);
  const c = enRango(comidas).filter((x) => x.kcal > 0);
  if (c.length < MINIMOS_ADAPTATIVO.diasComidos) return { ok: false, falta: "comidas" };
  const p = enRango(pesos);
  const pendiente = p.length >= MINIMOS_ADAPTATIVO.pesadas ? tendenciaPeso(p) : null;
  if (pendiente === null) return { ok: false, falta: "pesadas" };
  const mediaComida = c.reduce((a, x) => a + x.kcal, 0) / c.length;
  return { ok: true, kcal: mediaComida - pendiente * KCAL_POR_KG, mediaComida, kgPorSemana: pendiente * 7, dias };
}

/** Gasto añadido por los entrenos de un día; una sesión mixta cuenta como fuerza. */
export function gastoEntrenos(sesiones: readonly { minutos: number; tipo: "fuerza" | "movilidad" | "mixta" }[], pesoKg: number): number {
  return sesiones.reduce((t, s) => t + gastoEntreno(s.tipo === "movilidad" ? "movilidad" : "fuerza", s.minutos, pesoKg), 0);
}
