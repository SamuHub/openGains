import type { PuntoGps } from "./tipos";

/** Radio medio de la Tierra (IUGG), en metros. */
export const RADIO_TIERRA = 6_371_008.8;

const rad = (g: number) => (g * Math.PI) / 180;

/** Distancia en metros entre dos puntos por la fórmula del semiverseno. */
export function haversine(a: Pick<PuntoGps, "lat" | "lon">, b: Pick<PuntoGps, "lat" | "lon">): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * RADIO_TIERRA * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distancia acumulada en cada punto (la del primero es 0). */
export function distanciasAcumuladas(puntos: readonly Pick<PuntoGps, "lat" | "lon">[]): number[] {
  const out: number[] = [];
  let d = 0;
  puntos.forEach((p, i) => {
    if (i > 0) d += haversine(puntos[i - 1]!, p);
    out.push(d);
  });
  return out;
}
