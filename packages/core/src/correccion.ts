import type { Registro, RutinaEjercicio } from "./tipos";

/** Qué hacer con los kilos mal apuntados: faltaba o sobraba la barra, o se apuntó una mancuerna por dos o al revés. */
export type ModoCorreccion = "sumar" | "restar" | "doble" | "mitad";
export interface CorreccionPeso { modo: ModoCorreccion; /** Solo al sumar o restar. */ kg: number }

/** ¿Tiene kilos que corregir un ejercicio que se registra así? */
export const llevaKilos = (r: Registro) => r === "peso_reps" || r === "lastre" || r === "asistencia";

/** Los kilos corregidos, nunca por debajo de 0. Con lastre o asistencia, sin kilos es solo el cuerpo y se queda igual. */
export function corregirKg(kg: number | null, { modo, kg: n }: CorreccionPeso, registro: Registro): number | null {
  if (!llevaKilos(registro) || kg === null || (kg === 0 && registro !== "peso_reps")) return kg;
  const nuevo = modo === "sumar" ? kg + n : modo === "restar" ? kg - n : modo === "doble" ? kg * 2 : kg / 2;
  return Math.max(0, Math.round(nuevo * 1000) / 1000);
}

/** Los ejercicios de una rutina con el peso de uno corregido. Los que no tienen peso siguen sin él. */
export function corregirEnRutina(ejercicios: readonly RutinaEjercicio[], id: string, c: CorreccionPeso, registro: Registro): RutinaEjercicio[] {
  return ejercicios.map((e) => (e.ejercicioId === id ? { ...e, kg: corregirKg(e.kg, c, registro) } : e));
}
