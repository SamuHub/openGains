import type { Objetivo, Registro, Serie } from "./tipos";
import { puedePasar } from "./traspaso";

/** Lo que se apunta en una serie. */
export type ValoresSerie = Pick<Serie, "kg" | "reps" | "segundos" | "metros" | "respiraciones">;
export type CampoSerie = keyof ValoresSerie;

/** Sin estos datos una serie no se puede dar por hecha. Con lastre o asistencia los kilos son opcionales (0 = solo el cuerpo). */
const NECESARIOS: Record<Registro, CampoSerie[]> = {
  peso_reps: ["kg", "reps"], lastre: ["reps"], asistencia: ["reps"], reps: ["reps"], tiempo: ["segundos"], distancia_tiempo: ["metros", "segundos"],
};

/**
 * Valores con los que se marca una serie: lo escrito y, en lo que esté vacío, lo sugerido. `falta` es el primer dato
 * necesario que sigue sin valor. `medida` es la del bloque: los de movilidad de antes se medían por respiraciones.
 */
export function completarSerie(serie: ValoresSerie, sugerido: Partial<ValoresSerie> | null, registro: Registro, medida?: "respiraciones" | null) {
  const valores: ValoresSerie = {
    kg: serie.kg ?? sugerido?.kg ?? null, reps: serie.reps ?? sugerido?.reps ?? null, segundos: serie.segundos ?? sugerido?.segundos ?? null,
    metros: serie.metros ?? sugerido?.metros ?? null, respiraciones: serie.respiraciones ?? sugerido?.respiraciones ?? null,
  };
  const necesarios: CampoSerie[] = medida === "respiraciones" && registro === "tiempo" ? ["respiraciones"] : NECESARIOS[registro];
  return { valores, falta: necesarios.find((c) => !valores[c]) ?? null };
}

/**
 * Objetivo que conserva un ejercicio al sustituirlo: las series y las repeticiones, sin los kilos, que eran del
 * anterior. Si se registran distinto no sirve nada.
 */
export function objetivoSustituido(o: Objetivo | null | undefined, de: Registro, a: Registro): Objetivo | null {
  return o && puedePasar(de, a) ? { ...o, kg: null } : null;
}

/** Separa las series con algo hecho de las que faltan. Una pareja izquierda/derecha a medias cuenta como hecha entera. */
export function repartirSeries<T extends Pick<Serie, "hecha" | "lado">>(series: readonly T[]): { hechas: T[]; faltan: T[] } {
  const hechas: T[] = [], faltan: T[] = [];
  for (let i = 0; i < series.length; i++) {
    const s = series[i]!, sig = series[i + 1];
    const serie = s.lado === "izq" && sig?.lado === "der" ? [s, sig] : [s];
    i += serie.length - 1;
    (serie.some((x) => x.hecha === 1) ? hechas : faltan).push(...serie);
  }
  return { hechas, faltan };
}
