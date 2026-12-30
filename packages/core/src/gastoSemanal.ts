/**
 * Plan de calorías con una sola cuenta: el objetivo diario sale del gasto medio de los últimos 28 días,
 * calculado con `gastoDia` como en Inicio, y se recalcula una vez por semana. La báscula, con 4 semanas de datos,
 * propone corregirlo. Aquí está la cuenta; quien la guarda es el servicio de nutrición.
 */
import { sumarDias } from "./comida";
import { type DiaComido, type PuntoPeso, gastoAdaptativo, gastoDia, gastoEntreno } from "./energia";

/** Día a día sin entrenar que pregunta el plan y la parte del basal que añade. */
export type VidaDiaria = "sitting" | "standing" | "physical";
export const VIDA_DIARIA: Record<VidaDiaria, number> = { sitting: 0.2, standing: 0.35, physical: 0.5 };

/** Ventana del gasto medio y mínimo de días para fiarse de él. */
export const DIAS_GASTO = 28;
export const MINIMO_DIAS_GASTO = 14;

/** Sin datos: el día a día más los entrenos que se digan, de una hora de fuerza cada uno, repartidos en la semana. */
export function mantenimientoEstimado({ basal, vida, entrenosSemana, pesoKg }: { basal: number; vida: number; entrenosSemana: number; pesoKg: number }): number {
  return basal * (1 + vida) + (entrenosSemana * gastoEntreno("fuerza", 60, pesoKg)) / 7;
}

/** Lo registrado de un día: gasto añadido por entrenos y actividades, y lo andado según Salud (null sin pasos). */
export interface DiaGasto { dia: string; entreno: number; cardio: number; andar: number | null }

/**
 * Gasto medio de los días completos de los últimos 28 (hasta ayer), desde el primer día con datos de la app. Un día
 * sin nada registrado cuenta como descanso. null con menos de 14 días: entonces vale la estimación.
 */
export function mantenimientoMedido({ dias, basal, vida, desde, hoy }: { dias: readonly DiaGasto[]; basal: number; vida: number; desde: string; hoy: string }): { kcal: number; dias: number } | null {
  const ayer = sumarDias(hoy, -1);
  const inicio = [desde, sumarDias(hoy, -DIAS_GASTO)].sort().at(-1)!;
  const porDia = new Map(dias.map((d) => [d.dia, d]));
  let suma = 0, n = 0;
  for (let d = inicio; d <= ayer; d = sumarDias(d, 1)) {
    const r = porDia.get(d);
    suma += gastoDia({ basal, vida, entreno: r?.entreno ?? 0, cardio: r?.cardio ?? 0, andar: r?.andar ?? null }).total;
    n++;
  }
  return n < MINIMO_DIAS_GASTO ? null : { kcal: suma / n, dias: n };
}

/** Día de la semana de una fecha AAAA-MM-DD, con el domingo como 0 (como `Date.getDay`). */
const diaSemana = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** Último día de pesarse (por defecto, el lunes) que no es posterior a hoy. */
export function diaDePesarse(hoy: string, dia = 1): string {
  return sumarDias(hoy, -((diaSemana(hoy) - dia + 7) % 7));
}

/** Estado del recalculado automático tal como lo da el servicio (`automatic` de /onboarding). */
export interface PlanAutomatico {
  active: boolean;
  correction_kcal: number;
  correction_reviewed_on?: string | null;
  weekly?: { effective_from: string; maintenance_calories: string | number; previous_calories?: string | number | null } | null;
}

/** Toca recalcular si el plan es automático y su último recalculado es anterior al día de pesarse de esta semana. */
export function recalculoPendiente(plan: PlanAutomatico | null | undefined, hoy: string, dia = 1): boolean {
  if (!plan?.active) return false;
  return !plan.weekly || plan.weekly.effective_from < diaDePesarse(hoy, dia);
}

/**
 * Lo que pide la báscula para proponer una corrección: 4 semanas, 20 días con comidas y 4 pesadas, con 3 semanas entre
 * la primera y la última: cuatro pesadas seguidas solo miden el agua de esos días.
 */
export const MINIMOS_CORRECCION = { dias: 28, diasComidos: 20, pesadas: 4, diasEntrePesadas: 21 } as const;
/** Corrección máxima por revisión y diferencia mínima para proponerla. */
export const CORRECCION_MAXIMA = 200;
export const CORRECCION_MINIMA = 50;
/** Con menos de esta parte del basal, el día está apuntado a medias y no dice cuánto se comió. */
export const MINIMO_DIA_COMPLETO = 0.5;

export interface PropuestaCorreccion { delta: number; real: number; kgPorSemana: number }

/**
 * Gasto real de las últimas 4 semanas (lo comido y la tendencia del peso, `gastoAdaptativo`) frente al que da por
 * bueno el plan (mantenimiento de la semana más la corrección acumulada). Propone la diferencia, redondeada a 10 y
 * como mucho de ±200 kcal; null si es pequeña, si faltan datos o si se revisó hace menos de 4 semanas. Los días
 * apuntados a medias no cuentan ni para la media ni para el mínimo de días.
 */
export function propuestaCorreccion({ comidas, pesos, basal, hoy, mantenimiento, revisadaEl }: {
  comidas: readonly DiaComido[]; pesos: readonly PuntoPeso[]; basal: number; hoy: string; mantenimiento: number; revisadaEl?: string | null;
}): PropuestaCorreccion | null {
  const desde = sumarDias(hoy, -MINIMOS_CORRECCION.dias), hasta = sumarDias(hoy, -1);
  if (revisadaEl && revisadaEl > desde) return null;
  const enRango = <T extends { dia: string }>(xs: readonly T[]) => xs.filter((x) => x.dia >= desde && x.dia <= hasta);
  const completos = enRango(comidas).filter((c) => c.kcal > 0 && c.kcal >= basal * MINIMO_DIA_COMPLETO);
  if (completos.length < MINIMOS_CORRECCION.diasComidos) return null;
  const pesadas = enRango(pesos).map((p) => p.dia).sort();
  if (pesadas.length < MINIMOS_CORRECCION.pesadas) return null;
  if (sumarDias(pesadas[0]!, MINIMOS_CORRECCION.diasEntrePesadas) > pesadas.at(-1)!) return null;
  const g = gastoAdaptativo(completos, pesos, desde, hasta);
  if (!g.ok) return null;
  const bruto = Math.round((g.kcal - mantenimiento) / 10) * 10;
  if (Math.abs(bruto) < CORRECCION_MINIMA) return null;
  const delta = Math.max(-CORRECCION_MAXIMA, Math.min(CORRECCION_MAXIMA, bruto));
  return { delta, real: g.kcal, kgPorSemana: g.kgPorSemana };
}

/** Balance de la semana (de lunes a hoy) contando solo los días con comida apuntada; null si no hay ninguno. */
export function balanceSemana(dias: readonly { dia: string; comido: number; gasto: number }[], hoy: string): { kcal: number; dias: number } | null {
  const lunes = diaDePesarse(hoy, 1);
  const cuentan = dias.filter((d) => d.dia >= lunes && d.dia <= hoy && d.comido > 0);
  if (!cuentan.length) return null;
  return { kcal: cuentan.reduce((t, d) => t + d.comido - d.gasto, 0), dias: cuentan.length };
}
