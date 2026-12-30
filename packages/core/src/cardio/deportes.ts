/**
 * Deportes sin GPS: se registran a mano con duración e intensidad. El gasto sale del MET del Compendium of
 * Physical Activities (2011 y 2024) para cada intensidad, y los músculos son orientativos: principales y secundarios,
 * con los identificadores de la taxonomía del catálogo. No suman series ni volumen del gym.
 */
import { gastoCardio } from "../energia";
import { limpiarDetalle, type DetalleDeporte } from "./detalles";
import type { Actividad } from "./tipos";

export type DeporteManual =
  | "futbol" | "padel" | "tenis" | "baloncesto" | "voleibol" | "bloque" | "bici" | "natacion" | "caminar" | "otro";
export type DeporteGps = "carrera" | "caminata";

export type Intensidad = 1 | 2 | 3;
export const NOMBRE_INTENSIDAD: Record<Intensidad, string> = { 1: "Suave", 2: "Normal", 3: "Dura" };

export interface FichaDeporte {
  nombre: string;
  /** MET para suave, normal y dura. */
  met: readonly [number, number, number];
  principales: readonly string[];
  secundarios: readonly string[];
  /** Duraciones rápidas en minutos; la primera es la propuesta. */
  minutos: readonly number[];
  /** Ya no se ofrece al registrar; se conserva para las actividades que ya lo usan. */
  retirado?: true;
}

export const DEPORTES_MANUALES: Record<DeporteManual, FichaDeporte> = {
  futbol: { nombre: "Fútbol", met: [5, 7, 10], minutos: [40, 60, 90],
    principales: ["cuadriceps", "isquiotibiales", "gemelos", "gluteo"], secundarios: ["aductores", "flexores_cadera", "abdomen"] },
  padel: { nombre: "Pádel", met: [5, 6, 8], minutos: [60, 90, 120],
    principales: ["antebrazo", "cuadriceps", "gemelos"], secundarios: ["deltoide_anterior", "manguito_rotador", "oblicuos", "gluteo"] },
  tenis: { nombre: "Tenis", met: [5, 7.3, 8], minutos: [60, 90, 120],
    principales: ["antebrazo", "cuadriceps", "gemelos"], secundarios: ["deltoide_anterior", "manguito_rotador", "oblicuos", "gluteo"] },
  baloncesto: { nombre: "Baloncesto", met: [4.5, 6.5, 8], minutos: [40, 60, 90],
    principales: ["cuadriceps", "gemelos", "gluteo"], secundarios: ["deltoide_anterior", "triceps", "abdomen"] },
  voleibol: { nombre: "Voleibol", met: [3, 4, 6], minutos: [60, 90, 120], retirado: true,
    principales: ["cuadriceps", "gemelos"], secundarios: ["deltoide_anterior", "gluteo", "abdomen"] },
  bloque: { nombre: "Escalada", met: [4.5, 5.8, 7.5], minutos: [60, 90, 120],
    principales: ["antebrazo", "dorsal", "biceps"], secundarios: ["espalda_alta", "deltoide_posterior", "abdomen"] },
  bici: { nombre: "Bici", met: [4, 6.8, 8], minutos: [30, 60, 120],
    principales: ["cuadriceps", "gluteo"], secundarios: ["isquiotibiales", "gemelos"] },
  natacion: { nombre: "Natación", met: [5, 7, 9.8], minutos: [30, 45, 60],
    principales: ["dorsal", "deltoide_anterior"], secundarios: ["triceps", "pecho", "abdomen"] },
  // Caminata sin GPS: paseo, a paso normal o rápido (3,2, 4,8 y 6,4 km/h en el Compendium).
  caminar: { nombre: "Caminata", met: [2.8, 3.5, 5], minutos: [30, 45, 60],
    principales: ["gemelos", "cuadriceps", "gluteo"], secundarios: ["isquiotibiales", "soleo"] },
  // Otra actividad: el nombre va en `nota` y las kcal las escribe la persona; sin MET (no se estima) ni músculos.
  otro: { nombre: "Otras actividades", met: [1, 1, 1], minutos: [30, 60, 90], principales: [], secundarios: [] },
};

/** Deportes que se ofrecen al registrar, en su orden (sin los retirados). */
export const DEPORTES_ELEGIBLES = (Object.keys(DEPORTES_MANUALES) as DeporteManual[]).filter((d) => !DEPORTES_MANUALES[d].retirado);

/** Nombre que se enseña de una actividad: el que le puso la persona a «Otra» o, si no, el del deporte. */
export function nombreActividad(a: Pick<Actividad, "deporte" | "nota">): string {
  return a.deporte === "otro" && a.nota.trim() ? a.nota.trim() : nombreDeporte(a.deporte as DeporteGps | DeporteManual);
}

export const DEPORTES_GPS: Record<DeporteGps, string> = { carrera: "Carrera", caminata: "Caminata" };

export const esDeporteManual = (d: string): d is DeporteManual => Object.hasOwn(DEPORTES_MANUALES, d);
export const esDeporte = (d: unknown): d is DeporteGps | DeporteManual =>
  typeof d === "string" && (Object.hasOwn(DEPORTES_GPS, d) || esDeporteManual(d));

export function nombreDeporte(d: DeporteGps | DeporteManual): string {
  return esDeporteManual(d) ? DEPORTES_MANUALES[d].nombre : DEPORTES_GPS[d];
}

/** Gasto añadido por un deporte: (MET − 1) × kg × horas, como el entreno (el reposo ya lo cuenta el basal). */
export function gastoDeporte(d: DeporteManual, intensidad: Intensidad, minutos: number, pesoKg: number): number {
  if (!(minutos > 0) || !(pesoKg > 0)) return 0;
  return (DEPORTES_MANUALES[d].met[intensidad - 1]! - 1) * pesoKg * (minutos / 60);
}

/** Gasto de una actividad: el guardado si lo hay; si no, por distancia (GPS) o por MET (deporte a mano). */
export function gastoActividad(a: Pick<Actividad, "deporte" | "kcal" | "distancia" | "duracion" | "intensidad">, pesoKg: number | null): number {
  if (a.kcal !== null) return a.kcal;
  if (!pesoKg) return 0;
  return esDeporteManual(a.deporte) ? gastoDeporte(a.deporte, a.intensidad ?? 2, a.duracion / 60, pesoKg) : gastoCardio(a.distancia / 1000, pesoKg);
}

export interface DatosDeporte {
  perfilId: string;
  deporte: DeporteManual;
  intensidad: Intensidad;
  /** Inicio en ms y duración en minutos. */
  inicio: number;
  minutos: number;
  nota?: string;
  /** Detalles propios de escalada y fútbol. */
  detalle?: DetalleDeporte;
  /** Solo en «Otra»: las kcal que sabe la persona. */
  kcal?: number;
}

/** Kcal de una actividad a mano: las escritas en «Otra»; en el resto, por MET con el peso (null sin peso). */
function kcalManual(deporte: DeporteManual, intensidad: Intensidad, minutos: number, pesoKg: number | null, escritas?: number): number | null {
  if (deporte === "otro") return Math.max(0, Math.round(escritas ?? 0));
  return pesoKg ? Math.round(gastoDeporte(deporte, intensidad, minutos, pesoKg)) : null;
}

/** Actividad de un deporte registrado a mano: sin distancia, trazado ni parciales. */
export function crearActividadManual(d: DatosDeporte, id: string, pesoKg: number | null, ahora: number): Actividad {
  const duracion = Math.round(d.minutos * 60);
  const detalle = limpiarDetalle(d.deporte, d.detalle);
  return {
    id, actualizado: ahora, perfilId: d.perfilId, deporte: d.deporte, inicio: d.inicio, fin: d.inicio + duracion * 1000,
    duracion, enMovimiento: duracion, distancia: 0, desnivel: 0,
    kcal: kcalManual(d.deporte, d.intensidad, d.minutos, pesoKg, d.kcal),
    fuente: "manual", intensidad: d.intensidad, nota: (d.nota ?? "").trim(), sensacion: null, parciales: [], mejoresMarcas: [],
    ...(detalle ? { detalle } : {}),
  };
}

export interface CambiosDeporte {
  /** Día local (AAAA-MM-DD). Se conserva la hora del inicio. */
  dia: string;
  minutos: number;
  intensidad: Intensidad;
  /** Solo en «Otra». */
  nota?: string;
  kcal?: number;
}

/**
 * Cambios al editar una actividad a mano: día, minutos e intensidad y, en «Otra», nombre y kcal. El inicio conserva
 * su hora en el día nuevo; si así acabaría en el futuro, termina ahora. Las kcal se recalculan solo si cambian los minutos
 * o la intensidad (o sin peso se quedan como estaban), para no moverlas con el peso de hoy.
 */
export function editarActividadManual(a: Actividad, c: CambiosDeporte, pesoKg: number | null, ahora: number): Partial<Actividad> {
  if (!esDeporteManual(a.deporte)) return {};
  const duracion = Math.round(c.minutos * 60);
  const h = new Date(a.inicio);
  const hora = [h.getHours(), h.getMinutes(), h.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
  let inicio = new Date(`${c.dia}T${hora}`).getTime();
  if (inicio + duracion * 1000 > ahora) inicio = ahora - duracion * 1000;
  const otro = a.deporte === "otro";
  const cambiaGasto = duracion !== a.duracion || c.intensidad !== (a.intensidad ?? 2);
  const kcal = otro ? kcalManual("otro", c.intensidad, c.minutos, pesoKg, c.kcal)
    : cambiaGasto && pesoKg ? kcalManual(a.deporte, c.intensidad, c.minutos, pesoKg) : a.kcal;
  return {
    inicio, fin: inicio + duracion * 1000, duracion, enMovimiento: duracion, intensidad: c.intensidad, kcal, actualizado: ahora,
    ...(otro && c.nota !== undefined ? { nota: c.nota.trim() } : {}),
  };
}

export interface MusculoDeporte {
  /** Deportes (sin repetir, por orden de aparición) que lo trabajaron como principal o secundario. */
  deportes: DeporteManual[];
  principal: boolean;
  /** Última vez, en ms. */
  ultima: number;
}

/** Músculos trabajados por los deportes a mano de una lista de actividades (sin contar los de GPS). */
export function musculosDeDeportes(actividades: readonly Pick<Actividad, "deporte" | "inicio" | "borrado">[]): Record<string, MusculoDeporte> {
  const out: Record<string, MusculoDeporte> = {};
  for (const a of actividades) {
    if (a.borrado || !esDeporteManual(a.deporte)) continue;
    const f = DEPORTES_MANUALES[a.deporte];
    for (const [lista, principal] of [[f.principales, true], [f.secundarios, false]] as const) {
      for (const m of lista) {
        const x = out[m] ??= { deportes: [], principal: false, ultima: 0 };
        if (!x.deportes.includes(a.deporte)) x.deportes.push(a.deporte);
        x.principal ||= principal;
        x.ultima = Math.max(x.ultima, a.inicio);
      }
    }
  }
  return out;
}
