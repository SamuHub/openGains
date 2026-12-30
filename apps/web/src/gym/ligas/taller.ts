import type { Horneado } from "./relieve";
import Taller from "./taller.worker?worker";

const pedidos = new Map<number, Promise<Horneado | null>>();
const esperan = new Map<number, (h: Horneado | null) => void>();
/** Cada pieza ocupa unos 6 MB: se guardan las dos de un ascenso y poco más. */
const MAXIMO = 3;
let taller: Worker | null = null;
let roto = false;

function abrir(): Worker {
  if (taller) return taller;
  taller = new Taller();
  taller.addEventListener("message", ({ data }: MessageEvent<{ rango: number; h: Horneado | null }>) => {
    esperan.get(data.rango)?.(data.h);
    esperan.delete(data.rango);
    if (!data.h) pedidos.delete(data.rango);
  });
  // Si el taller no arranca, no se le vuelve a pedir nada: quien espera, y los siguientes, siguen con las imágenes.
  taller.addEventListener("error", () => {
    roto = true;
    taller?.terminate();
    taller = null;
    for (const f of esperan.values()) f(null);
    esperan.clear();
    pedidos.clear();
  });
  return taller;
}

/** El casco de un rango, listo para la luz. Null si este navegador no puede hacerlo. */
export function casco(rango: number): Promise<Horneado | null> {
  if (roto) return Promise.resolve(null);
  let p = pedidos.get(rango);
  if (p) { pedidos.delete(rango); pedidos.set(rango, p); return p; }
  p = new Promise((listo) => {
    try { const t = abrir(); esperan.set(rango, listo); t.postMessage(rango); } catch { listo(null); }
  });
  pedidos.set(rango, p);
  for (const viejo of pedidos.keys()) { if (pedidos.size <= MAXIMO) break; if (!esperan.has(viejo)) pedidos.delete(viejo); }
  return p;
}
