/**
 * Recordatorio semanal para pesarse: día y hora en Perfil › Avisos, por defecto el lunes a las 8:00. La API manda
 * un aviso Web Push a esa hora en la zona de la persona, salvo si ya se ha pesado; ese día, Inicio dice «Toca pesarte»
 * hasta que llega la medida.
 */
import { sumarDias } from "./comida";
import { diaEnZona } from "./salud";

export interface Recordatorio {
  activo: boolean;
  /** Día de la semana como `Date.getDay`: 0 es el domingo y 1 el lunes. */
  dia: number;
  /** «HH:MM», 24 horas. */
  hora: string;
}

export const RECORDATORIO_POR_DEFECTO: Recordatorio = { activo: false, dia: 1, hora: "08:00" };
export const ZONA_RECORDATORIO = "Europe/Madrid";
export const NOMBRE_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;

/** Lo que devuelve `GET /api/avisos`: el recordatorio de la cuenta y la clave pública VAPID (null si la API no manda avisos). */
export interface EstadoAvisos { recordatorio: Recordatorio; clavePublica: string | null }

/** Un aviso que se pasó de su hora más de esto (la API estuvo parada) ya no se manda: se espera a la semana siguiente. */
export const AVISO_CADUCA = 6 * 3_600_000;

/** Lo que dice el aviso: cómo pesarse para que sea fiable. Al tocarlo, abre «Cuerpo y progreso». */
export const AVISO_PESARSE = {
  titulo: "Toca pesarte",
  texto: "Al levantarte, después del baño y antes de comer, beber o entrenar. Descalzo, con los pies secos y la báscula en su sitio.",
  url: "/progreso",
} as const;

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
export const horaValida = (x: unknown): x is string => typeof x === "string" && HORA.test(x);
export const diaValido = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 6;

/** Día de la semana (0 domingo) de una fecha AAAA-MM-DD. */
export const diaDeLaSemana = (dia: string) => new Date(`${dia}T00:00:00Z`).getUTCDay();

/** Cuánto adelanta la zona a UTC en el instante `t`, en ms (Madrid en invierno, una hora). */
function desfase(t: number, zona: string): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(t);
  const p = Object.fromEntries(partes.map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(t / 1000) * 1000;
}

/**
 * Instante (ms) de una fecha y hora de reloj en la zona. En el cambio de hora de primavera, una hora que no existe pasa
 * a la misma hora de reloj ya cambiado (las 2:30 son las 3:30); en el de otoño, de las dos, la segunda.
 */
export function instanteLocal(dia: string, hora: string, zona: string): number {
  const [a, m, d] = dia.split("-").map(Number);
  const [h, mi] = hora.split(":").map(Number);
  const ingenuo = Date.UTC(a!, m! - 1, d!, h!, mi!);
  return ingenuo - desfase(ingenuo - desfase(ingenuo, zona), zona);
}

/** Siguiente aviso después de `ahora`: el próximo día elegido a su hora, en la zona dada. */
export function proximoAviso(r: Pick<Recordatorio, "dia" | "hora">, ahora: number, zona = ZONA_RECORDATORIO): number {
  const hoy = diaEnZona(zona)(ahora);
  for (let k = 0; k <= 7; k++) {
    const dia = sumarDias(hoy, k);
    if (diaDeLaSemana(dia) !== r.dia) continue;
    const t = instanteLocal(dia, r.hora, zona);
    if (t > ahora) return t;
  }
  return instanteLocal(sumarDias(hoy, 14), r.hora, zona); // inalcanzable: entre 0 y 7 días siempre hay uno
}

/** Inicio dice «Toca pesarte» el día elegido hasta que hay una medida de ese día. */
export function tocaPesarse(r: Pick<Recordatorio, "dia">, hoy: string, ultimaPesada: string | null | undefined): boolean {
  return diaDeLaSemana(hoy) === r.dia && ultimaPesada !== hoy;
}
