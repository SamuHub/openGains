import type { Ejercicio, Serie } from "./tipos";

/**
 * Marca de una serie: lo que mide en su ejercicio. Los kilos levantados con peso o con lastre, las repeticiones con el
 * peso corporal y los segundos en los de fuerza por tiempo. La movilidad y la asistencia no tienen marca.
 */
export type UnidadMarca = "kg" | "reps" | "s";

export function unidadMarca(e: Pick<Ejercicio, "tipo" | "registro">): UnidadMarca | null {
  if (e.tipo !== "fuerza") return null;
  switch (e.registro) {
    case "peso_reps": case "lastre": return "kg";
    case "reps": return "reps";
    case "tiempo": return "s";
    default: return null;
  }
}

/** La marca de una serie (0 si no cuenta: sin hacer, borrada o de calentamiento). */
export function valorMarca(
  s: Pick<Serie, "kg" | "reps" | "segundos" | "tipo" | "hecha"> & { borrado?: 0 | 1 },
  e: Pick<Ejercicio, "tipo" | "registro">,
): number {
  const u = unidadMarca(e);
  if (!u || s.hecha !== 1 || s.borrado || s.tipo === "calentamiento") return 0;
  if (u === "reps") return s.reps ?? 0;
  if (u === "s") return s.segundos ?? 0;
  return (s.reps ?? 0) >= 1 ? s.kg ?? 0 : 0;
}

const decimal = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10).replace(".", ","));

/** La cifra y la unidad de una marca: «100» «kg», «15» «reps», «30» «s», «2» «min». */
export function textoMarca(valor: number, unidad: UnidadMarca): { cifra: string; unidad: string } {
  if (unidad === "s" && valor >= 60) return { cifra: decimal(valor / 60), unidad: "min" };
  return { cifra: decimal(valor), unidad };
}
