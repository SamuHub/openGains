import {
  bloquesSesion, colorMaximo, COLORES_ESCALADA, duracion, esDeporteManual, NOMBRE_INTENSIDAD, NOMBRE_RESULTADO_FUTBOL, nombreDeporte, numero,
  nombreActividad, type Actividad, type Deporte, type DetalleFutbol,
} from "@opengains/core";
import type { NombreIcono } from "../ui/Icono";

export { nombreActividad, nombreDeporte };

export const ICONO_DEPORTE: Record<Deporte, NombreIcono> = {
  carrera: "ruta", caminata: "pasos", futbol: "balon", padel: "raqueta", tenis: "raqueta", baloncesto: "canasta",
  voleibol: "voley", bloque: "presa", bici: "bici", natacion: "ola", caminar: "pasos", otro: "pulso",
};

/**
 * Línea corta de una actividad: km y tiempo con GPS; en los deportes a mano, el tiempo y sus detalles o, sin ellos,
 * la intensidad.
 */
export function lineaActividad(a: Pick<Actividad, "deporte" | "distancia" | "enMovimiento" | "intensidad" | "detalle">) {
  if (!esDeporteManual(a.deporte)) return `${numero(a.distancia / 1000)} km · ${duracion(a.enMovimiento)}`;
  return `${duracionCorta(a.enMovimiento)} · ${lineaDetalle(a) ?? NOMBRE_INTENSIDAD[a.intensidad ?? 2].toLowerCase()}`;
}

/** Detalles en corto: «12 bloques · máx. azul» o «partido ganado · 2 goles». Null si no hay nada que contar. */
export function lineaDetalle(a: Pick<Actividad, "deporte" | "detalle">): string | null {
  if (!a.detalle) return null;
  if (a.deporte === "bloque") {
    const n = bloquesSesion(a), max = colorMaximo(a);
    const nombre = COLORES_ESCALADA.find((c) => c.color === max)?.nombre.toLowerCase();
    // Espacios duros para que «5 bloques» y «máx. azul» no se partan.
    return n ? `${n}\u00a0${n === 1 ? "bloque" : "bloques"}${nombre ? ` · máx.\u00a0${nombre}` : ""}` : null;
  }
  if (a.deporte !== "futbol") return null;
  const d = a.detalle as DetalleFutbol;
  const tipo = d.modo === "entreno" ? "entreno" : d.resultado ? `partido ${NOMBRE_RESULTADO_FUTBOL[d.resultado].toLowerCase()}` : d.modo ? "partido" : null;
  const goles = d.goles ? `${d.goles}\u00a0${d.goles === 1 ? "gol" : "goles"}` : null;
  return [tipo, goles].filter(Boolean).join(" · ") || null;
}

/** «40 min», «1 h», «1 h 30 min». */
export function duracionCorta(segundos: number) {
  const min = Math.round(segundos / 60), h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

export function nombreDistancia(m: number) {
  if (m === 21097.5) return "Media maratón";
  if (m === 42195) return "Maratón";
  return m < 1000 ? `${numero(m, 0)} m` : `${numero(m / 1000)} km`;
}
