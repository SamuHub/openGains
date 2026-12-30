/**
 * Plan de comida: configuración inicial y objetivos.
 * El cálculo (Mifflin–St Jeor) lo hace el servicio de nutrición; aquí está lo que decide la pantalla:
 * qué pasos hay, cómo se recalcula el reparto al editarlo y qué se puede guardar.
 */
import { parsear } from "./formato";

export type ObjetivoPlan = "lose" | "maintain" | "gain";
export type ModoPlan = "calculate" | "manual";
/** Pasos que guarda el servidor en el borrador. «mode» es el estado inicial: la vía se elige en Comida. */
export type PasoPlan = "mode" | "objective" | "adjustment" | "age" | "equation" | "height" | "weight" | "activity" | "training" | "summary";

/** Ajustes respecto a mantenimiento que admite el servidor, por objetivo. */
export const INTENSIDADES: Record<ObjetivoPlan, readonly number[]> = {
  lose: [-0.1, -0.15, -0.2],
  maintain: [0],
  gain: [0.05, 0.1],
};
export const INTENSIDAD_INICIAL: Record<ObjetivoPlan, number> = { lose: -0.15, maintain: 0, gain: 0.05 };

/** Pasos del cuestionario. Mantener no tiene intensidad; la vía manual va directa al reparto. */
export function pasosPlan(modo: ModoPlan, objetivo?: ObjetivoPlan | null): PasoPlan[] {
  if (modo === "manual") return ["summary"];
  return ["objective", ...(objetivo === "maintain" ? [] : (["adjustment"] as PasoPlan[])), "age", "equation", "height", "weight", "activity", "training", "summary"];
}

/** Redondeo con las mitades hacia arriba (como ROUND_HALF_UP del servidor), sin el error de coma flotante de 1,005. */
export function redondear(n: number, decimales: number): number {
  const f = 10 ** decimales;
  return Math.round(Number((n * f).toPrecision(12))) / f;
}

/** Valores del reparto tal como se escriben (texto con coma o punto). */
export interface Reparto { calorias: string; proteina: string; hidratos: string; grasa: string; fibra: string }
export type CampoReparto = keyof Reparto;

export const energiaDeMacros = (proteina: number, hidratos: number, grasa: number) => 4 * proteina + 4 * hidratos + 9 * grasa;

/** Número para un campo de texto: con coma decimal y sin separador de miles (que se leería como decimal). */
export function textoEntrada(valor: number | string | null | undefined, decimales = 1): string {
  if (valor === null || valor === undefined || valor === "") return "";
  const n = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(n)) return "";
  return String(redondear(n, decimales)).replace(".", ",");
}

/**
 * Cambia un campo del reparto. En un plan calculado se mantiene la cuadratura:
 * calorías, proteína o grasa recalculan los hidratos restantes; los hidratos recalculan las calorías.
 * En la vía manual (y mientras falte algún número) cada campo es independiente.
 */
export function cambiarReparto(r: Reparto, campo: CampoReparto, valor: string, calculado: boolean): Reparto {
  const nuevo = { ...r, [campo]: valor };
  if (!calculado || campo === "fibra") return nuevo;
  const c = parsear(nuevo.calorias), p = parsear(nuevo.proteina), h = parsear(nuevo.hidratos), g = parsear(nuevo.grasa);
  if (c === null || p === null || h === null || g === null) return nuevo;
  if (campo === "hidratos") nuevo.calorias = textoEntrada(redondear(energiaDeMacros(p, h, g), 0), 0);
  else nuevo.hidratos = textoEntrada(redondear((c - 4 * p - 9 * g) / 4, 1), 1);
  return nuevo;
}

export interface ObjetivosNumericos { calories: number; protein: number; carbohydrates: number; fat: number; fiber: number | null }

/** Diferencia en kcal entre las calorías y la energía de los macros, si pasa de 5 (aviso informativo de la vía manual). */
export function descuadre(o: ObjetivosNumericos): number | null {
  const d = o.calories - energiaDeMacros(o.protein, o.carbohydrates, o.fat);
  return Math.abs(d) > 5 ? d : null;
}

/** Valida el reparto. Devuelve los objetivos para el servidor o el primer problema, en una frase. */
export function validarReparto(r: Reparto, calculado: boolean): { ok: true; objetivos: ObjetivosNumericos } | { ok: false; error: string } {
  const c = parsear(r.calorias), p = parsear(r.proteina), h = parsear(r.hidratos), g = parsear(r.grasa);
  const f = r.fibra.trim() === "" ? null : parsear(r.fibra);
  if (c === null || p === null || h === null || g === null) return { ok: false, error: "Completa las calorías y los tres macros." };
  if (r.fibra.trim() !== "" && f === null) return { ok: false, error: "La fibra no es un número." };
  if (c <= 0 || c > 100_000) return { ok: false, error: "Las calorías tienen que ser mayores que cero." };
  if ([p, h, g, f ?? 0].some((n) => n < 0 || n > 10_000)) {
    return { ok: false, error: h < 0 ? "Las proteínas y grasas superan tus calorías. Revisa el reparto." : "Los macros no pueden ser negativos." };
  }
  if (calculado && 4 * p + 9 * g > c) return { ok: false, error: "Las proteínas y grasas superan tus calorías. Revisa el reparto." };
  return { ok: true, objetivos: { calories: c, protein: p, carbohydrates: h, fat: g, fiber: f } };
}

/** Datos numéricos del cuestionario y sus límites (técnicos, no clínicos). */
export type MedidaPlan = "age" | "height_cm" | "weight_kg" | "target_weight_kg";
export const LIMITES_MEDIDA: Record<MedidaPlan, { min: number; max: number; entero?: boolean }> = {
  age: { min: 18, max: 120, entero: true },
  height_cm: { min: 0, max: 300 },
  weight_kg: { min: 0, max: 600 },
  target_weight_kg: { min: 0, max: 600 },
};

/** Problema de una medida escrita, o null si vale. La edad es entera entre 18 y 120; altura y pesos, positivos. */
export function errorMedida(medida: MedidaPlan, texto: string): string | null {
  const n = parsear(texto);
  if (n === null) return medida === "target_weight_kg" && texto.trim() === "" ? null : "Escribe un número.";
  const { min, max, entero } = LIMITES_MEDIDA[medida];
  if (medida === "age") {
    if (!Number.isInteger(n)) return "La edad es un número entero.";
    if (n < min) return "El plan es para mayores de 18 años.";
    if (n > max) return "Revisa la edad.";
    return null;
  }
  if (entero && !Number.isInteger(n)) return "Escribe un número entero.";
  if (n <= min) return "Tiene que ser mayor que cero.";
  if (n > max) return medida === "height_cm" ? "Revisa la altura." : "Revisa el peso.";
  return null;
}

/** Fecha local del móvil (AAAA-MM-DD): los objetivos se aplican desde «hoy» en la zona de quien los guarda. */
export function fechaLocal(d: Date = new Date()): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Proteína por kilo de peso real, como texto del campo con dos decimales; vacío sin proteína o sin peso. */
export function porKiloDeReparto(r: Reparto, pesoKg: number | null): string {
  const p = parsear(r.proteina);
  if (p === null || !pesoKg || pesoKg <= 0) return "";
  return textoEntrada(redondear(p / pesoKg, 2), 2);
}

/**
 * Escribir la proteína en g/kg: pasa a gramos con el peso real (un decimal) y sigue la cuadratura del reparto como si
 * se hubieran escrito los gramos. Si el texto aún no es un número, el reparto no cambia.
 */
export function cambiarPorKilo(r: Reparto, texto: string, pesoKg: number, calculado: boolean): Reparto {
  const g = parsear(texto);
  if (g === null || g < 0 || !(pesoKg > 0)) return r;
  return cambiarReparto(r, "proteina", textoEntrada(redondear(g * pesoKg, 1), 1), calculado);
}
