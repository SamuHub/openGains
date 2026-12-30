import type { PuntoGps } from "./tipos";

/** [oeste, sur, este, norte]. */
export type Recuadro = readonly [number, number, number, number];

type LatLon = Pick<PuntoGps, "lat" | "lon">;

/** Recuadro [oeste, sur, este, norte] de una ruta; null sin puntos. */
export function encuadre(puntos: readonly LatLon[]): [number, number, number, number] | null {
  if (!puntos.length) return null;
  let o = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of puntos) { o = Math.min(o, p.lon); e = Math.max(e, p.lon); s = Math.min(s, p.lat); n = Math.max(n, p.lat); }
  return [o, s, e, n];
}

/** ¿Cabe la ruta entera en el mapa? Si no, se dibuja sin mapa de fondo. */
export function dentroDelMapa(puntos: readonly LatLon[], mapa: Recuadro): boolean {
  const r = encuadre(puntos);
  const [o, s, e, n] = mapa;
  return !!r && r[0] >= o && r[1] >= s && r[2] <= e && r[3] <= n;
}

/**
 * Ruta dibujada en una caja de `ancho` × `alto` sin mapa (vista previa, sin conexión o fuera del mapa): proyección
 * equirectangular con la longitud corregida por la latitud media, centrada y sin deformar.
 */
export function proyectarRuta(puntos: readonly LatLon[], ancho: number, alto: number, margen = 12, cortes: ReadonlySet<number> = new Set()): { xy: (p: LatLon) => { x: number; y: number }; d: string; inicio: { x: number; y: number }; fin: { x: number; y: number } } | null {
  const r = encuadre(puntos);
  if (!r || puntos.length < 2) return null;
  const [o, s, e, n] = r;
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const w = (e - o) * k, h = n - s;
  const escala = Math.min((ancho - 2 * margen) / (w || 1e-9), (alto - 2 * margen) / (h || 1e-9));
  const dx = (ancho - w * escala) / 2, dy = (alto - h * escala) / 2;
  const xy = (p: LatLon) => ({ x: dx + (p.lon - o) * k * escala, y: dy + (n - p.lat) * escala });
  const d = puntos.map((p, i) => { const { x, y } = xy(p); return `${i && !cortes.has(i) ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join("");
  return { d, xy, inicio: xy(puntos[0]!), fin: xy(puntos.at(-1)!) };
}

const M_POR_GRADO = 111_320;

/**
 * Ruta simplificada con Douglas-Peucker: quita los puntos que se separan menos de `tolerancia` metros de la línea entre
 * sus vecinos. Para pintar muchas rutas a la vez (mapa de calor) sin miles de puntos por salida.
 */
export function simplificarRuta<T extends LatLon>(puntos: readonly T[], tolerancia = 8): T[] {
  if (puntos.length < 3) return [...puntos];
  const k = Math.cos((puntos[0]!.lat * Math.PI) / 180);
  const xy = puntos.map((p) => [p.lon * k * M_POR_GRADO, p.lat * M_POR_GRADO] as const);
  const quedan = new Uint8Array(puntos.length);
  quedan[0] = quedan[puntos.length - 1] = 1;
  const pila: [number, number][] = [[0, puntos.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop()!;
    const [ax, ay] = xy[a]!, [bx, by] = xy[b]!;
    const dx = bx - ax, dy = by - ay, largo2 = dx * dx + dy * dy;
    let lejos = -1, max = tolerancia;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i]!;
      const t = largo2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / largo2)) : 0;
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > max) { max = d; lejos = i; }
    }
    if (lejos >= 0) { quedan[lejos] = 1; pila.push([a, lejos], [lejos, b]); }
  }
  return puntos.filter((_, i) => quedan[i]);
}

/**
 * Recuadro [oeste, sur, este, norte] de las salidas habituales: deja fuera las salidas enteras cuyo centro está a más de
 * `radioKm` del centro habitual (el de la salida más cercana a todas), para que una salida lejana (de viaje) no aleje el mapa de donde se corre siempre.
 * Cada salida es una lista de tramos.
 */
export function encuadreHabitual(salidas: readonly (readonly (readonly LatLon[])[])[], radioKm = 15): [number, number, number, number] | null {
  const centros = salidas.map((tramos) => {
    const r = encuadre(tramos.flat());
    return r ? { lon: (r[0] + r[2]) / 2, lat: (r[1] + r[3]) / 2 } : null;
  });
  const validos = centros.filter((c): c is LatLon => c !== null);
  if (!validos.length) return null;
  const k = Math.cos((validos[0]!.lat * Math.PI) / 180);
  const km = (a: LatLon, b: LatLon) => Math.hypot((a.lon - b.lon) * k, a.lat - b.lat) * (M_POR_GRADO / 1000);
  // El centro es el de la salida más cercana a todas las demás (medoide): siempre es una salida real, no una mezcla.
  let centro = validos[0]!, mejor = Infinity;
  for (const c of validos) {
    const suma = validos.reduce((t, x) => t + km(c, x), 0);
    if (suma < mejor) { mejor = suma; centro = c; }
  }
  const cerca = salidas.filter((_, i) => { const c = centros[i]; return c && km(c, centro) <= radioKm; });
  return encuadre(cerca.flat(2));
}

/** Varias rutas en un mismo dibujo de `ancho` × `alto` (sin mapa), encuadradas en `recuadro`; lo que se sale queda fuera de la caja. */
export function proyectarRutas(rutas: readonly (readonly LatLon[])[], ancho: number, alto: number, recuadro: readonly [number, number, number, number], margen = 12): string[] {
  const [o, s, e, n] = recuadro;
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const w = (e - o) * k, h = n - s;
  const escala = Math.min((ancho - 2 * margen) / (w || 1e-9), (alto - 2 * margen) / (h || 1e-9));
  const dx = (ancho - w * escala) / 2, dy = (alto - h * escala) / 2;
  return rutas.map((r) => r.map((p, i) => `${i ? "L" : "M"}${(dx + (p.lon - o) * k * escala).toFixed(1)} ${(dy + (n - p.lat) * escala).toFixed(1)}`).join(""));
}
