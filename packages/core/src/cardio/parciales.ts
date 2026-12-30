/** Parciales por km y mejores marcas, sobre la distancia y el tiempo en movimiento acumulados de cada punto. */

export interface Parcial {
  /** Número del km (1, 2…); el último puede ser incompleto. */
  km: number;
  metros: number;
  segundos: number;
  /** Ritmo en segundos por km. */
  ritmo: number;
}

/** Tiempo (interpolado) en que la distancia acumulada llega a `d`; null si no llega. Avanza desde `desde`. */
function tiempoEn(distancia: readonly number[], tiempo: readonly number[], d: number, desde = 0): { t: number; i: number } | null {
  for (let i = Math.max(1, desde); i < distancia.length; i++) {
    const d1 = distancia[i]!;
    if (d1 < d) continue;
    const d0 = distancia[i - 1]!, t0 = tiempo[i - 1]!, t1 = tiempo[i]!;
    return { t: d1 === d0 ? t1 : t0 + ((d - d0) / (d1 - d0)) * (t1 - t0), i };
  }
  return null;
}

/** Parciales de `cada` metros (1 km por defecto). El resto final sale si pasa de 50 m. */
export function parciales(distancia: readonly number[], tiempo: readonly number[], cada = 1000): Parcial[] {
  const total = distancia.at(-1) ?? 0;
  const out: Parcial[] = [];
  let tAnterior = 0, i = 0;
  for (let k = 1; k * cada <= total; k++) {
    const r = tiempoEn(distancia, tiempo, k * cada, i);
    if (!r) break;
    const segundos = r.t - tAnterior;
    out.push({ km: k, metros: cada, segundos, ritmo: segundos * (1000 / cada) });
    tAnterior = r.t;
    i = r.i;
  }
  const resto = total - out.length * cada;
  if (resto > 50) {
    const segundos = (tiempo.at(-1) ?? 0) - tAnterior;
    out.push({ km: out.length + 1, metros: resto, segundos, ritmo: (segundos / resto) * 1000 });
  }
  return out;
}

/** Distancias de las mejores marcas (m): 400 m, 1 km, 5 km, 10 km, media maratón y maratón. */
export const DISTANCIAS_MARCA = [400, 1000, 5000, 10000, 21097.5, 42195] as const;

export interface Marca { distancia: number; segundos: number; /** Segundos en movimiento al empezar el tramo. */ desde: number }

/**
 * Mejor tiempo para cada distancia dentro de la actividad (ventana deslizante): para cada punto de salida, el tiempo
 * hasta cubrir la distancia, interpolado. Dos punteros: O(n) por distancia.
 */
export function mejoresMarcas(distancia: readonly number[], tiempo: readonly number[], distancias: readonly number[] = DISTANCIAS_MARCA): Marca[] {
  const total = distancia.at(-1) ?? 0;
  const out: Marca[] = [];
  for (const D of distancias) {
    if (D > total) continue;
    let mejor: Marca | null = null;
    let j = 1;
    for (let i = 0; i < distancia.length; i++) {
      const meta = distancia[i]! + D;
      if (meta > total) break;
      if (j <= i) j = i + 1;
      while (j < distancia.length && distancia[j]! < meta) j++;
      if (j >= distancia.length) break;
      const d0 = distancia[j - 1]!, d1 = distancia[j]!, t0 = tiempo[j - 1]!, t1 = tiempo[j]!;
      const fin = d1 === d0 ? t1 : t0 + ((meta - d0) / (d1 - d0)) * (t1 - t0);
      const s = fin - tiempo[i]!;
      if (!mejor || s < mejor.segundos) mejor = { distancia: D, segundos: s, desde: tiempo[i]! };
    }
    if (mejor) out.push(mejor);
  }
  return out;
}
