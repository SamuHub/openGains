import { gastoCardio } from "../energia";
import { desnivel } from "./desnivel";
import { limpiar, suavizar } from "./limpieza";
import { acumulados, tramos } from "./movimiento";
import { type Marca, mejoresMarcas, type Parcial, parciales } from "./parciales";
import type { Intervalo, PuntoGps } from "./tipos";

export interface ResumenActividad {
  inicio: number;
  fin: number;
  /** Segundos de principio a fin. */
  duracion: number;
  /** Segundos en movimiento (sin pausas manuales ni automáticas). */
  enMovimiento: number;
  /** Metros en movimiento. */
  distancia: number;
  /** Segundos por km en movimiento; null sin distancia. */
  ritmoMedio: number | null;
  desnivel: { subida: number; bajada: number };
  kcal: number | null;
  parciales: Parcial[];
  mejoresMarcas: Marca[];
  /** Puntos ya limpios y suavizados, con su distancia y tiempo en movimiento acumulados (para mapa y gráficas). */
  puntos: PuntoGps[];
  distancias: number[];
  tiempos: number[];
}

/** Suaviza cada tramo continuo para que una pausa o un hueco no arrastre los puntos de sus extremos. */
export function puntosDeActividad(bruto: readonly PuntoGps[], pausas: readonly Intervalo[] = []): PuntoGps[] {
  const puntos = limpiar(bruto);
  if (!pausas.length) return suavizar(puntos, 5);
  const salida: PuntoGps[] = [];
  let desde = 0;
  for (let i = 1; i < puntos.length; i++) {
    if (!pausas.some(([a, b]) => puntos[i - 1]!.t < b && puntos[i]!.t > a)) continue;
    for (const p of suavizar(puntos.slice(desde, i), 5)) salida.push(p);
    desde = i;
  }
  for (const p of suavizar(puntos.slice(desde), 5)) salida.push(p);
  return salida;
}

/**
 * Todo lo que se enseña de una actividad, a partir de los puntos en bruto: limpieza de saltos, suavizado, pausa
 * automática (y las manuales), distancia, desnivel, parciales por km, mejores marcas y kcal estimadas con el peso.
 */
export function resumirActividad(bruto: readonly PuntoGps[], op: { pausas?: readonly Intervalo[]; pesoKg?: number | null } = {}): ResumenActividad | null {
  const puntos = puntosDeActividad(bruto, op.pausas);
  if (puntos.length < 2) return null;
  const ts = tramos(puntos, { pausas: op.pausas });
  const { distancia: distancias, tiempo: tiempos } = acumulados(ts);
  const distancia = distancias.at(-1)!, enMovimiento = tiempos.at(-1)!;
  const inicio = puntos[0]!.t, fin = puntos.at(-1)!.t;
  return {
    inicio, fin, duracion: (fin - inicio) / 1000, enMovimiento, distancia,
    ritmoMedio: distancia > 0 ? (enMovimiento / distancia) * 1000 : null,
    desnivel: desnivel(suavizar(puntos, 5).map((p) => p.ele)),
    kcal: op.pesoKg ? gastoCardio(distancia / 1000, op.pesoKg) : null,
    parciales: parciales(distancias, tiempos),
    mejoresMarcas: mejoresMarcas(distancias, tiempos),
    puntos, distancias, tiempos,
  };
}
