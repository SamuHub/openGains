import { desfaseDia, fechaLocal, type ModoPlan, type ObjetivoPlan, parsear, type PasoPlan, pasosPlan, type Reparto, textoEntrada } from "@opengains/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { clienteConsultas, consultaNutricion } from "../servicios/consultas";
import type { components } from "../servicios/nutricion.gen";

type Esquemas = components["schemas"];
export type Borrador = Esquemas["OnboardingDraft-Output"];
export type BorradorEntrada = Esquemas["OnboardingDraft-Input"];
export type Perfil = Esquemas["CalculationProfile-Output"];
export type Actividad = NonNullable<Borrador["activity"]>;
export type Ecuacion = NonNullable<Borrador["equation"]>;

/** Cuenta del servicio de nutrición (la del email de Access). */
export const useYo = () => useQuery(consultaNutricion("/users/me"));
export const useEstadoPlan = () => useQuery(consultaNutricion("/onboarding"));
/** Objetivos vigentes un día (null si no hay ninguno). */
export const useObjetivosDia = (uid: string | undefined, dia: string) =>
  useQuery({ ...consultaNutricion("/goals/current", { params: { query: { user_id: uid ?? "", day: dia } } }), enabled: !!uid, placeholderData: keepPreviousData });
export const useObjetivosHoy = (uid: string | undefined) => useObjetivosDia(uid, fechaLocal());
/** Comidas de un día local, con sus totales. Al cambiar de día se conservan las anteriores hasta tener las nuevas. */
export const useComidasDia = (uid: string | undefined, dia: string) =>
  useQuery({
    ...consultaNutricion("/meals", { params: { query: { user_id: uid ?? "", day: dia, timezone_offset_minutes: desfaseDia(dia) } } }),
    enabled: !!uid, placeholderData: keepPreviousData,
  });
/** Una comida guardada con sus entradas (sin id, nada). `activa: false` deja de pedirla (tras eliminarla). */
const consultaComida = (uid: string, id: string) => consultaNutricion("/meals/{meal_id}", { params: { path: { meal_id: id }, query: { user_id: uid } } });
export const useComida = (uid: string | undefined, id: string | undefined, activa = true) =>
  useQuery({ ...consultaComida(uid ?? "", id ?? ""), enabled: !!uid && !!id && activa });
/**
 * Pide de antemano el detalle de las comidas que se ven en el día: al tocar una, Ajustar sube ya con su contenido
 * en lugar de subir vacía y llenarse de golpe al acabar.
 */
export function usePrecargarComidas(uid: string, ids: readonly string[]) {
  const clave = ids.join(",");
  useEffect(() => {
    for (const id of clave ? clave.split(",") : []) void clienteConsultas.prefetchQuery(consultaComida(uid, id));
  }, [uid, clave]);
}
export type DetalleComida = Esquemas["MealDetailResponse"];
/** Zona del móvil: el progreso agrupa por su día local, igual que el día de Comida. */
export const zona = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Días seguidos con comidas registradas hasta hoy. */
export const useRacha = (uid: string | undefined) =>
  useQuery({ ...consultaNutricion("/progress/streak", { params: { query: { user_id: uid ?? "", end_day: fechaLocal(), timezone: zona() } } }), enabled: !!uid });
/** Totales por día con comidas (los días sin datos no vienen) en los `dias` que acaban en `fin`. */
export const useDiasProgreso = (uid: string | undefined, dias: number, fin: string) =>
  useQuery({
    ...consultaNutricion("/progress/calories", { params: { query: { user_id: uid ?? "", days: dias, end_day: fin, timezone: zona() } } }),
    enabled: !!uid, placeholderData: keepPreviousData,
  });
export type DiaProgreso = Esquemas["ProgressDay"];
/** Medias y adherencia del periodo. */
export const useResumenProgreso = (uid: string | undefined, dias: number, fin: string) =>
  useQuery({
    ...consultaNutricion("/progress/summary", { params: { query: { user_id: uid ?? "", days: dias, end_day: fin, timezone: zona() } } }),
    enabled: !!uid, placeholderData: keepPreviousData,
  });
export type DiaComidas = Esquemas["DayMealsResponse"];
export type ComidaLista = Esquemas["MealListItem"];

/** Estado del cuestionario en la pantalla: las medidas y el reparto, tal como se escriben. */
export interface Cuestionario {
  modo: ModoPlan;
  paso: PasoPlan;
  objective: ObjetivoPlan | null;
  adjustment: number | null;
  equation: Ecuacion | null;
  activity: Actividad | null;
  trainings_per_week: number | null;
  age: string;
  height_cm: string;
  weight_kg: string;
  target_weight_kg: string;
  reparto: Reparto | null;
}

const numeroONull = (t: string) => parsear(t);
const decimal = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));

export const repartoVacio = (): Reparto => ({ calorias: "", proteina: "", hidratos: "", grasa: "", fibra: "30" });

/** Reparto desde números o decimales del servidor («2150.000»). */
export function repartoDe(g: { calories?: string | number | null; protein?: string | number | null; carbohydrates?: string | number | null; fat?: string | number | null; fiber?: string | number | null }): Reparto {
  return {
    calorias: textoEntrada(g.calories ?? null, 0),
    proteina: textoEntrada(g.protein ?? null),
    hidratos: textoEntrada(g.carbohydrates ?? null),
    grasa: textoEntrada(g.fat ?? null),
    fibra: textoEntrada(g.fiber ?? null),
  };
}

/** Del borrador o el perfil guardados al estado de la pantalla. */
export function cuestionarioDe(origen: Borrador | Perfil | null | undefined, modo: ModoPlan, paso?: PasoPlan): Cuestionario {
  const o: Partial<Borrador> | Perfil = origen ?? {};
  const objective = o.objective ?? null;
  return {
    modo,
    paso: paso && paso !== "mode" ? paso : pasosPlan(modo, objective)[0]!,
    objective,
    adjustment: decimal(o.adjustment),
    equation: o.equation ?? null,
    activity: o.activity ?? null,
    trainings_per_week: o.trainings_per_week ?? null,
    age: o.age == null ? "" : String(o.age),
    height_cm: textoEntrada(o.height_cm ?? null),
    weight_kg: textoEntrada(o.weight_kg ?? null),
    target_weight_kg: textoEntrada(o.target_weight_kg ?? null),
    reparto: "goals" in o && o.goals ? repartoDe(o.goals) : modo === "manual" ? repartoVacio() : null,
  };
}

/** Del estado de la pantalla al borrador del servidor: admite datos incompletos; lo que no es un número va vacío. */
export function borradorDe(c: Cuestionario): BorradorEntrada {
  const r = c.reparto;
  const g = (t: string) => numeroONull(t) ?? (t.trim() === "" ? "" : null);
  return {
    mode: c.modo,
    step: c.paso,
    objective: c.objective,
    adjustment: c.adjustment,
    equation: c.equation,
    activity: c.activity,
    trainings_per_week: c.trainings_per_week,
    age: (() => { const n = numeroONull(c.age); return n !== null && Number.isInteger(n) ? n : null; })(),
    height_cm: numeroONull(c.height_cm),
    weight_kg: numeroONull(c.weight_kg),
    target_weight_kg: numeroONull(c.target_weight_kg),
    goals: r ? { calories: g(r.calorias), protein: g(r.proteina), carbohydrates: g(r.hidratos), fat: g(r.grasa), fiber: g(r.fibra) } : null,
  };
}

/** Perfil para calcular o confirmar; null si falta algo. */
export function perfilDe(c: Cuestionario) {
  const age = numeroONull(c.age), height = numeroONull(c.height_cm), weight = numeroONull(c.weight_kg);
  if (!c.objective || c.adjustment === null || !c.equation || !c.activity || c.trainings_per_week === null || age === null || height === null || weight === null) return null;
  return {
    objective: c.objective, adjustment: c.adjustment, age, equation: c.equation, activity: c.activity, trainings_per_week: c.trainings_per_week,
    height_cm: height, weight_kg: weight, target_weight_kg: numeroONull(c.target_weight_kg),
  };
}
