import type { Deporte, Intervalo, PuntoGps } from "./tipos";

/**
 * Lectura de actividades grabadas con otra app: GPX, TCX y FIT. Sin dependencias ni DOMParser (corre igual en el
 * navegador y en los tests): los XML se leen con expresiones regulares sobre sus etiquetas conocidas.
 */
export interface ActividadImportada {
  puntos: PuntoGps[];
  /** Saltos entre segmentos del archivo (trkseg de GPX, Lap de TCX, pausas de FIT). */
  huecos: Intervalo[];
  deporte: Deporte | null;
  nombre: string | null;
}

export class ErrorImportar extends Error {}

const entidades: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };
const texto = (s: string) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : entidades[e] ?? m)
  .trim();
/** Contenido de la primera etiqueta `nombre` (con o sin prefijo de espacio de nombres). */
const etiqueta = (xml: string, nombre: string) => {
  const m = new RegExp(`<(?:\\w+:)?${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nombre}>`, "i").exec(xml);
  return m ? texto(m[1]!) : null;
};
const bloques = (xml: string, nombre: string) =>
  [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nombre}(\\s[^>]*)?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${nombre}>)`, "gi"))].map((m) => ({ attrs: m[1] ?? "", cuerpo: m[2] ?? "" }));
const atributo = (attrs: string, nombre: string) => {
  const m = new RegExp(`\\b${nombre}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(attrs);
  return m ? m[2]! : null;
};
const numeroONull = (s: string | null) => (s === null || s === "" ? null : Number.isFinite(Number(s)) ? Number(s) : null);

function deporteDe(s: string | null | undefined): Deporte | null {
  const v = (s ?? "").toLowerCase();
  if (/run|carrera|correr|jog/.test(v)) return "carrera";
  if (/walk|hik|camin|senderismo|paseo/.test(v)) return "caminata";
  return null;
}

/** Huecos entre segmentos: del último punto de uno al primero del siguiente. */
function unirSegmentos(segmentos: PuntoGps[][]): { puntos: PuntoGps[]; huecos: Intervalo[] } {
  const llenos = segmentos.filter((s) => s.length);
  const huecos: Intervalo[] = [];
  llenos.forEach((s, i) => { if (i > 0) huecos.push([llenos[i - 1]!.at(-1)!.t, s[0]!.t]); });
  return { puntos: llenos.flat(), huecos };
}

export function leerGpx(xml: string): ActividadImportada {
  if (!/<(?:\w+:)?gpx[\s>]/i.test(xml)) throw new ErrorImportar("No es un archivo GPX.");
  const trk = bloques(xml, "trk")[0]?.cuerpo ?? xml;
  const segmentos = bloques(trk, "trkseg").map(({ cuerpo }) => bloques(cuerpo, "trkpt").flatMap(({ attrs, cuerpo: p }) => {
    const lat = numeroONull(atributo(attrs, "lat")), lon = numeroONull(atributo(attrs, "lon"));
    const t = Date.parse(etiqueta(p, "time") ?? "");
    return lat === null || lon === null || !Number.isFinite(t) ? [] : [{ t, lat, lon, ele: numeroONull(etiqueta(p, "ele")) }];
  }));
  const { puntos, huecos } = unirSegmentos(segmentos);
  if (puntos.length < 2) throw new ErrorImportar("El archivo no tiene un recorrido con hora en cada punto.");
  return { puntos, huecos, deporte: deporteDe(etiqueta(trk, "type")), nombre: etiqueta(trk, "name") ?? etiqueta(xml, "name") };
}

export function leerTcx(xml: string): ActividadImportada {
  if (!/<(?:\w+:)?TrainingCenterDatabase[\s>]/i.test(xml)) throw new ErrorImportar("No es un archivo TCX.");
  const actividad = bloques(xml, "Activity")[0];
  if (!actividad) throw new ErrorImportar("El archivo no tiene ninguna actividad.");
  const segmentos = bloques(actividad.cuerpo, "Lap").map(({ cuerpo }) => bloques(cuerpo, "Trackpoint").flatMap(({ cuerpo: p }) => {
    const lat = numeroONull(etiqueta(p, "LatitudeDegrees")), lon = numeroONull(etiqueta(p, "LongitudeDegrees"));
    const t = Date.parse(etiqueta(p, "Time") ?? "");
    return lat === null || lon === null || !Number.isFinite(t) ? [] : [{ t, lat, lon, ele: numeroONull(etiqueta(p, "AltitudeMeters")) }];
  }));
  const { puntos, huecos } = unirSegmentos(segmentos);
  if (puntos.length < 2) throw new ErrorImportar("El archivo no tiene posiciones del GPS (¿cinta de correr?).");
  return { puntos, huecos, deporte: deporteDe(atributo(actividad.attrs, "Sport")), nombre: etiqueta(actividad.cuerpo, "Notes") };
}

// ------------------------------------------------------------------------------------------------ FIT

/** Segundos entre la época Unix y la de FIT (31-12-1989 00:00 UTC). */
const EPOCA_FIT = 631_065_600;
const SEMICIRCULO = 180 / 2 ** 31;

interface CampoDef { num: number; tam: number; base: number }
interface Def { global: number; le: boolean; campos: CampoDef[]; tamDev: number }

/** Lee un entero del tamaño del campo; null si es el valor «no válido» de FIT para ese tipo. */
function entero(v: DataView, o: number, c: CampoDef, le: boolean): number | null {
  const tipo = c.base & 0x1f;
  switch (c.tam) {
    case 1: { const x = v.getUint8(o); return tipo === 1 ? (x === 0x7f ? null : v.getInt8(o)) : x === 0xff ? null : x; }
    case 2: { const x = v.getUint16(o, le); return tipo === 3 ? (x === 0x7fff ? null : v.getInt16(o, le)) : x === 0xffff ? null : x; }
    case 4: { const x = v.getUint32(o, le); return tipo === 5 ? (x === 0x7fffffff ? null : v.getInt32(o, le)) : x === 0xffffffff ? null : x; }
    default: return null;
  }
}

const DEPORTE_FIT: Record<number, Deporte> = { 1: "carrera", 11: "caminata", 17: "caminata" };

/**
 * FIT (Garmin y la mayoría de relojes): mensajes `record` (20) con hora, posición en semicírculos y altitud, `session`
 * (18) con el deporte y `event` (21) de parar y seguir el cronómetro, que dan los huecos. Incluye las cabeceras de
 * hora comprimida. No comprueba el CRC.
 */
export function leerFit(datos: Uint8Array): ActividadImportada {
  const v = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
  if (datos.length < 12 || String.fromCharCode(...datos.subarray(8, 12)) !== ".FIT") throw new ErrorImportar("No es un archivo FIT.");
  const cab = v.getUint8(0);
  const fin = Math.min(datos.length, cab + v.getUint32(4, true));
  const defs = new Map<number, Def>();
  const puntos: PuntoGps[] = [];
  const huecos: Intervalo[] = [];
  let deporte: Deporte | null = null;
  let ultimaHora = 0, parado: number | null = null;
  let o = cab;
  try {
    while (o < fin) {
      const h = v.getUint8(o++);
      if (h & 0x40 && !(h & 0x80)) { // definición
        const le = v.getUint8(o + 1) === 0;
        const global = v.getUint16(o + 2, le);
        const n = v.getUint8(o + 4);
        o += 5;
        const campos: CampoDef[] = [];
        for (let i = 0; i < n; i++, o += 3) campos.push({ num: v.getUint8(o), tam: v.getUint8(o + 1), base: v.getUint8(o + 2) });
        let tamDev = 0;
        if (h & 0x20) {
          const nd = v.getUint8(o++);
          for (let i = 0; i < nd; i++, o += 3) tamDev += v.getUint8(o + 1);
        }
        defs.set(h & 0x0f, { global, le, campos, tamDev });
        continue;
      }
      const comprimida = (h & 0x80) !== 0;
      const def = defs.get(comprimida ? (h >> 5) & 0x03 : h & 0x0f);
      if (!def) throw new ErrorImportar("El archivo FIT está dañado.");
      const c: Record<number, number | null> = {};
      for (const f of def.campos) { c[f.num] = entero(v, o, f, def.le); o += f.tam; }
      o += def.tamDev;
      if (comprimida) {
        const desfase = h & 0x1f;
        const base = ultimaHora % 32;
        ultimaHora = ultimaHora - base + desfase + (desfase >= base ? 0 : 32);
      } else if (c[253] != null) ultimaHora = c[253]!;
      const t = (ultimaHora + EPOCA_FIT) * 1000;
      if (def.global === 20 && c[0] != null && c[1] != null) {
        const altitud = c[78] ?? c[2] ?? null; // enhanced_altitude o altitude: escala 5, desfase 500
        puntos.push({ t, lat: c[0]! * SEMICIRCULO, lon: c[1]! * SEMICIRCULO, ele: altitud === null ? null : altitud / 5 - 500 });
      } else if (def.global === 18 && c[5] != null) {
        deporte = DEPORTE_FIT[c[5]!] ?? deporte;
      } else if (def.global === 21 && c[0] === 0) { // evento del cronómetro: 0 = parar, 4 = parar todo; 1 = seguir
        if ((c[1] === 4 || c[1] === 0) && parado === null) parado = t;
        else if (c[1] === 1 && parado !== null) { if (t > parado) huecos.push([parado, t]); parado = null; }
      }
    }
  } catch (e) {
    if (e instanceof ErrorImportar) throw e;
    throw new ErrorImportar("El archivo FIT está dañado.");
  }
  if (puntos.length < 2) throw new ErrorImportar("El archivo no tiene posiciones del GPS.");
  return { puntos, huecos: huecos.filter(([a]) => a < puntos.at(-1)!.t), deporte, nombre: null };
}

/** Lee un archivo por su extensión (o su contenido si no la tiene). */
export function leerActividad(nombreArchivo: string, datos: Uint8Array): ActividadImportada {
  const ext = nombreArchivo.toLowerCase().split(".").pop();
  if (ext === "fit" || String.fromCharCode(...datos.subarray(8, 12)) === ".FIT") return leerFit(datos);
  const xml = new TextDecoder().decode(datos);
  if (ext === "tcx" || /<(?:\w+:)?TrainingCenterDatabase[\s>]/i.test(xml)) return leerTcx(xml);
  if (ext === "gpx" || /<(?:\w+:)?gpx[\s>]/i.test(xml)) return leerGpx(xml);
  throw new ErrorImportar("Formato no admitido: usa GPX, TCX o FIT.");
}

export const TAM_MAX_ARCHIVO_CARDIO = 16 * 1024 * 1024;
