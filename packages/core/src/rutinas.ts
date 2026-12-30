import type { RutinaEjercicio } from "./tipos";

/** Cuántas veces aparece cada id (un ejercicio puede estar dos veces en una rutina). */
function contar(ids: readonly string[]) {
  const m = new Map<string, number>();
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
}

/**
 * Ejercicios añadidos y quitados en un entreno respecto a su rutina, contando repeticiones del mismo
 * ejercicio. El orden no cuenta: cambiar el orden no basta para proponer guardar la rutina.
 */
export function cambiosRutina(rutina: readonly string[], sesion: readonly string[]): { anadidos: string[]; quitados: string[] } {
  const r = contar(rutina), s = contar(sesion);
  const anadidos: string[] = [], quitados: string[] = [];
  for (const [id, n] of s) for (let i = (r.get(id) ?? 0); i < n; i++) anadidos.push(id);
  for (const [id, n] of r) for (let i = (s.get(id) ?? 0); i < n; i++) quitados.push(id);
  return { anadidos, quitados };
}

/**
 * Ejercicios de la rutina tras guardar los cambios de un entreno: en el orden del entreno, cada ejercicio que ya
 * estaba conserva su configuración (series, reps, kg y descanso de la rutina) y los nuevos traen la del entreno.
 */
export function fusionarRutina(rutina: readonly RutinaEjercicio[], sesion: readonly RutinaEjercicio[]): RutinaEjercicio[] {
  const libres = new Map<string, RutinaEjercicio[]>();
  for (const e of rutina) libres.set(e.ejercicioId, [...(libres.get(e.ejercicioId) ?? []), e]);
  return sesion.map((e) => libres.get(e.ejercicioId)?.shift() ?? e);
}
