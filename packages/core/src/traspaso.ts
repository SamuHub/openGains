import type { Registro, RutinaEjercicio } from "./tipos";

/**
 * ¿Se pueden pasar las series de un ejercicio a otro sin perder ni falsear nada? Tienen que registrarse
 * igual: los kilos de una asistencia no son los de una barra. La excepción es de solo repeticiones a lastre,
 * porque sin kilos ya se lee como repeticiones.
 */
export function puedePasar(de: Registro, a: Registro): boolean {
  return de === a || (de === "reps" && a === "lastre");
}

/** Los ejercicios de una rutina con uno cambiado por otro. Conserva sus series, repeticiones, peso y descanso. */
export function cambiarEnRutina(ejercicios: readonly RutinaEjercicio[], de: string, a: string): RutinaEjercicio[] {
  return ejercicios.map((e) => (e.ejercicioId === de ? { ...e, ejercicioId: a } : e));
}
