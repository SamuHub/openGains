import type { Intervalo, PuntoGps } from "./tipos";

/**
 * Codificación compacta del trazado: cada serie (tiempo en ms, latitud y longitud en millonésimas de
 * grado, altitud en décimas de metro) se guarda como diferencias con el punto anterior, en el formato de las
 * polilíneas de Google (caracteres ASCII del 63 al 126, seguros en JSON). Sin operaciones de bits: los tiempos
 * absolutos no caben en 32 bits.
 */
export interface TrazadoCodificado {
  v: 1;
  n: number;
  t: string;
  lat: string;
  lon: string;
  /** null si ningún punto tiene altitud. Las altitudes que faltan se rellenan con la anterior conocida. */
  ele: string | null;
  /** Precisión horizontal en décimas de metro; -1 indica un punto sin precisión. */
  precision?: string;
  huecos: Intervalo[];
}

function escribir(valores: readonly number[]): string {
  let out = "", previo = 0;
  for (const v of valores) {
    const d = v - previo;
    previo = v;
    let z = d < 0 ? -2 * d - 1 : 2 * d; // zigzag
    do {
      let trozo = z % 32;
      z = Math.floor(z / 32);
      if (z > 0) trozo += 32;
      out += String.fromCharCode(trozo + 63);
    } while (z > 0);
  }
  return out;
}

function leer(texto: string, n: number): number[] {
  const out: number[] = [];
  let i = 0, previo = 0;
  while (out.length < n) {
    let z = 0, mult = 1, trozo: number;
    do {
      if (i >= texto.length) throw new Error("Trazado incompleto.");
      trozo = texto.charCodeAt(i++) - 63;
      if (trozo < 0 || trozo > 63) throw new Error("Trazado con caracteres no válidos.");
      z += (trozo % 32) * mult;
      mult *= 32;
    } while (trozo >= 32);
    previo += z % 2 ? -(z + 1) / 2 : z / 2;
    out.push(previo);
  }
  return out;
}

export function codificarTrazado(puntos: readonly PuntoGps[], huecos: readonly Intervalo[] = []): TrazadoCodificado {
  const hayEle = puntos.some((p) => p.ele != null);
  let ultima = puntos.find((p) => p.ele != null)?.ele ?? 0;
  const ele = puntos.map((p) => { if (p.ele != null) ultima = p.ele; return Math.round(ultima * 10); });
  return {
    v: 1,
    n: puntos.length,
    t: escribir(puntos.map((p) => Math.round(p.t))),
    lat: escribir(puntos.map((p) => Math.round(p.lat * 1e6))),
    lon: escribir(puntos.map((p) => Math.round(p.lon * 1e6))),
    ele: hayEle ? escribir(ele) : null,
    ...(puntos.some((p) => p.precision != null) ? { precision: escribir(puntos.map((p) => p.precision == null ? -1 : Math.round(p.precision * 10))) } : {}),
    huecos: huecos.map(([a, b]) => [a, b] as const),
  };
}

export function decodificarTrazado(c: TrazadoCodificado): { puntos: PuntoGps[]; huecos: Intervalo[] } {
  if (c.v !== 1) throw new Error("Versión de trazado desconocida.");
  const t = leer(c.t, c.n), lat = leer(c.lat, c.n), lon = leer(c.lon, c.n);
  const ele = c.ele === null ? null : leer(c.ele, c.n);
  const precision = c.precision === undefined ? null : leer(c.precision, c.n);
  return {
    puntos: t.map((ti, i) => ({
      t: ti, lat: lat[i]! / 1e6, lon: lon[i]! / 1e6, ele: ele ? ele[i]! / 10 : null,
      ...(precision && precision[i]! >= 0 ? { precision: precision[i]! / 10 } : {}),
    })),
    huecos: c.huecos.map(([a, b]) => [a, b] as const),
  };
}
