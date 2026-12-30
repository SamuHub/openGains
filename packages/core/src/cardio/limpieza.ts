import { haversine } from "./geo";
import type { PuntoGps } from "./tipos";

export interface OpcionesLimpieza {
  /** Puntos con peor precisión se descartan (m). */
  precisionMax?: number;
  /** Velocidad imposible a pie: un punto que la supera respecto al anterior es un salto del GPS (m/s). */
  velocidadMax?: number;
  /** Tras tantos saltos seguidos se acepta la nueva posición (el GPS se había quedado atrás, no saltó). */
  saltosParaAceptar?: number;
}

/**
 * Limpia un trazado: ordena por tiempo, quita tiempos repetidos, puntos imprecisos y saltos del GPS (velocidad
 * imposible desde el último punto bueno). Si varios puntos seguidos «saltan», el desplazamiento era real y se acepta.
 */
export function limpiar(puntos: readonly PuntoGps[], op: OpcionesLimpieza = {}): PuntoGps[] {
  const { precisionMax = 35, velocidadMax = 10, saltosParaAceptar = 3 } = op;
  const orden = [...puntos]
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Number.isFinite(p.t) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)
    .filter((p) => p.precision == null || p.precision <= precisionMax)
    .sort((a, b) => a.t - b.t);
  const out: PuntoGps[] = [];
  let saltos = 0;
  for (const p of orden) {
    const ultimo = out.at(-1);
    if (!ultimo) { out.push(p); continue; }
    const dt = (p.t - ultimo.t) / 1000;
    if (dt <= 0) continue;
    if (haversine(ultimo, p) / dt > velocidadMax && ++saltos < saltosParaAceptar) continue;
    saltos = 0;
    out.push(p);
  }
  return out;
}

/**
 * Suaviza posición y altitud con una media móvil centrada de `ventana` puntos (impar). Quita el zigzag del GPS, que
 * alarga la distancia. Los extremos usan la ventana que cabe, así que el primero y el último no se mueven.
 */
export function suavizar(puntos: readonly PuntoGps[], ventana = 3): PuntoGps[] {
  const r = Math.max(0, Math.floor(ventana / 2));
  if (r === 0) return [...puntos];
  return puntos.map((p, i) => {
    const k = Math.min(r, i, puntos.length - 1 - i);
    if (k === 0) return p;
    let lat = 0, lon = 0, ele = 0, nEle = 0;
    for (let j = i - k; j <= i + k; j++) {
      const q = puntos[j]!;
      lat += q.lat;
      lon += q.lon;
      if (q.ele != null) { ele += q.ele; nEle++; }
    }
    const n = 2 * k + 1;
    return { ...p, lat: lat / n, lon: lon / n, ele: p.ele == null ? p.ele : ele / nEle };
  });
}
