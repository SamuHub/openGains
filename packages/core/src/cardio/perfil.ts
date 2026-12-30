import { limpiar } from "./limpieza";
import { simplificarRuta } from "./proyeccion";
import type { ResumenActividad } from "./resumen";
import type { Intervalo, PuntoGps } from "./tipos";

/** Índices en los que se levanta el trazo del mapa por una pausa o un hueco. */
export function cortesDeRuta(puntos: readonly PuntoGps[], huecos: readonly Intervalo[]): ReadonlySet<number> {
  const cortes = new Set<number>();
  for (let i = 1; i < puntos.length; i++) {
    if (huecos.some(([a, b]) => puntos[i - 1]!.t < b && puntos[i]!.t > a)) cortes.add(i);
  }
  return cortes;
}

/**
 * Tramos de una ruta para el mapa de calor: limpia el GPS, la corta en las pausas y huecos y simplifica cada tramo
 * (`tolerancia` en metros). Sin tramos de un solo punto.
 */
export function tramosDeRuta(puntos: readonly PuntoGps[], huecos: readonly Intervalo[], tolerancia = 8): PuntoGps[][] {
  const limpios = limpiar(puntos);
  const cortes = cortesDeRuta(limpios, huecos);
  const tramos: PuntoGps[][] = [[]];
  limpios.forEach((p, i) => {
    if (cortes.has(i)) tramos.push([]);
    tramos.at(-1)!.push(p);
  });
  return tramos.filter((t) => t.length >= 2).map((t) => simplificarRuta(t, tolerancia));
}

/** Muestras espaciadas en distancia para que ambas gráficas y el mapa usen el mismo cursor. */
export function perfilDeRuta({ puntos, distancias, tiempos, distancia }: ResumenActividad) {
  if (distancia <= 0) return [];
  const n = Math.min(120, Math.max(2, Math.ceil(distancia / 60)));
  let i = 1;
  let tiempoPrevio = 0;
  let ritmoPrevio = 0;
  const muestras = Array.from({ length: n + 1 }, (_, j) => {
    const metros = distancia * (j / n);
    while (i < distancias.length - 1 && (distancias[i]! < metros || distancias[i] === distancias[i - 1])) i++;
    const anterior = puntos[i - 1]!, actual = puntos[i]!;
    const tramo = distancias[i]! - distancias[i - 1]!;
    const f = tramo > 0 ? Math.max(0, (metros - distancias[i - 1]!) / tramo) : 0;
    const entre = (a: number, b: number) => a + (b - a) * f;
    const tiempo = entre(tiempos[i - 1]!, tiempos[i]!);
    if (j > 0) ritmoPrevio = (tiempo - tiempoPrevio) * 1000 / (distancia / n);
    tiempoPrevio = tiempo;
    return {
      metros, ritmo: ritmoPrevio,
      altitud: anterior.ele != null && actual.ele != null ? entre(anterior.ele, actual.ele) : anterior.ele ?? actual.ele ?? null,
      punto: { lat: entre(anterior.lat, actual.lat), lon: entre(anterior.lon, actual.lon) },
    };
  });
  muestras[0]!.ritmo = muestras[1]!.ritmo;
  return muestras;
}
