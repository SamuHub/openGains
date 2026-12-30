import { esDeporte, esDeporteManual } from "./deportes";
import { detalleValido } from "./detalles";
import type { Actividad, Trazado } from "./tipos";

/** Tamaño máximo de un trazado en JSON: unas 4 horas a 1 Hz caben con holgura (una hora ocupa < 40 kB). */
export const TAM_MAX_TRAZADO = 1_000_000;
/** Tamaño máximo de una actividad en JSON (parciales y marcas incluidos). */
export const TAM_MAX_ACTIVIDAD = 64_000;

const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const texto = (x: unknown): x is string => typeof x === "string";

/** Forma mínima de una actividad que llega por la sincronización. */
export function actividadValida(d: Record<string, unknown>): d is Record<string, unknown> & Actividad {
  return texto(d.perfilId) && esDeporte(d.deporte)
    && num(d.inicio) && num(d.fin) && d.fin >= d.inicio && num(d.duracion) && num(d.enMovimiento)
    && num(d.distancia) && d.distancia >= 0 && num(d.desnivel) && (d.kcal === null || num(d.kcal))
    && (d.fuente === "gps" || d.fuente === "archivo" || d.fuente === "manual")
    && (d.fuente === "manual") === esDeporteManual(d.deporte as string)
    && (d.intensidad === undefined || d.intensidad === 1 || d.intensidad === 2 || d.intensidad === 3) && texto(d.nota) && d.nota.length <= 2000
    && detalleValido(d.deporte, d.detalle)
    && (d.sensacion === null || (num(d.sensacion) && d.sensacion >= 1 && d.sensacion <= 5))
    && Array.isArray(d.parciales) && Array.isArray(d.mejoresMarcas)
    && JSON.stringify(d).length <= TAM_MAX_ACTIVIDAD;
}

/** Forma y tamaño de un trazado que llega por la sincronización. */
export function trazadoValido(d: Record<string, unknown>): d is Record<string, unknown> & Trazado {
  const p = d.puntos as Record<string, unknown> | null | undefined;
  return texto(d.perfilId) && !!p && typeof p === "object" && p.v === 1 && num(p.n) && Number.isInteger(p.n) && p.n >= 0
    && texto(p.t) && texto(p.lat) && texto(p.lon) && (p.ele === null || texto(p.ele))
    && (p.precision === undefined || texto(p.precision))
    && Array.isArray(p.huecos) && p.huecos.every((h) => Array.isArray(h) && h.length === 2 && num(h[0]) && num(h[1]))
    && JSON.stringify(d).length <= TAM_MAX_TRAZADO;
}
