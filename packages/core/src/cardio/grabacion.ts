import { limpiar } from "./limpieza";
import { acumulados, tramos } from "./movimiento";
import { parciales } from "./parciales";
import { puntosDeActividad, resumirActividad } from "./resumen";
import { codificarTrazado } from "./trazado";
import type { Actividad, Deporte, Intervalo, PuntoGps, Trazado } from "./tipos";

/** Grabación en curso: se guarda en el móvil y no se sincroniza; al terminar se convierte en actividad. */
export interface Grabacion {
  id: string;
  perfilId: string;
  deporte: Deporte;
  inicio: number;
  /** Pausas manuales ya cerradas. */
  pausas: Intervalo[];
  /** Si está en pausa manual, desde cuándo. */
  pausadaDesde: number | null;
  /** Kilómetros ya avisados por voz. */
  kmAvisados: number;
}

export interface EnVivo {
  distancia: number;
  /** Segundos en movimiento, contando el rato desde el último punto mientras se corre. */
  enMovimiento: number;
  /** Segundos por km de los últimos 30 s; null parado o sin datos. */
  ritmoActual: number | null;
  ritmoMedio: number | null;
  /** Parado sin haber pulsado pausa. */
  pausaAutomatica: boolean;
  /** Último km completo: su número, ritmo y el tiempo total al cerrarlo. */
  ultimoKm: { km: number; ritmo: number; total: number } | null;
}

/** Pausas manuales cerradas y la abierta (hasta el infinito). */
export const pausasDe = (g: Pick<Grabacion, "pausas" | "pausadaDesde">): Intervalo[] =>
  g.pausadaDesde === null ? g.pausas : [...g.pausas, [g.pausadaDesde, Infinity]];

/** Sin puntos más tiempo que esto (y sin pausa), el reloj deja de correr: el GPS se ha perdido o la app se durmió. */
const SIN_SENAL = 10_000;

/** Cifras de la pantalla de carrera con los puntos grabados hasta `ahora`. */
export function enVivo(bruto: readonly PuntoGps[], g: Pick<Grabacion, "pausas" | "pausadaDesde">, ahora: number): EnVivo {
  const manuales = pausasDe(g);
  const pausas = [...manuales, ...huecosDe(limpiar(bruto), manuales)];
  const puntos = puntosDeActividad(bruto, pausas);
  const ts = tramos(puntos, { pausas });
  const { distancia: d, tiempo: tm } = acumulados(ts);
  const distancia = d.at(-1) ?? 0;
  const ultimo = puntos.at(-1);
  const moviendo = ts.at(-1)?.enMovimiento ?? false;
  const enPausa = g.pausadaDesde !== null;
  let enMovimiento = tm.at(-1) ?? 0;
  const conSenal = ultimo && ahora - ultimo.t < SIN_SENAL;
  if (ultimo && moviendo && !enPausa && conSenal) enMovimiento += Math.max(0, ahora - ultimo.t) / 1000;

  let ritmoActual: number | null = null;
  if (ultimo && moviendo && !enPausa && conSenal) {
    let j = puntos.length - 1;
    while (j > 0 && ultimo.t - puntos[j - 1]!.t <= 30_000) j--;
    const metros = distancia - d[j]!, segundos = (tm.at(-1) ?? 0) - tm[j]!;
    if (metros >= 25 && segundos > 0) ritmoActual = (segundos / metros) * 1000;
  }
  const km = parciales(d, tm).filter((p) => p.metros === 1000);
  const ultimoKm = km.length ? { km: km.length, ritmo: km.at(-1)!.ritmo, total: km.reduce((t, p) => t + p.segundos, 0) } : null;
  return {
    distancia, enMovimiento, ritmoActual,
    ritmoMedio: distancia >= 50 ? (enMovimiento / distancia) * 1000 : null,
    pausaAutomatica: !!conSenal && !enPausa && ts.length > 0 && !moviendo,
    ultimoKm,
  };
}

/** Huecos: saltos de más de `umbral` ms entre puntos fuera de una pausa (iOS suspendió la página o se perdió el GPS). */
export function huecosDe(puntos: readonly PuntoGps[], pausas: readonly Intervalo[], umbral = 15_000): Intervalo[] {
  const out: Intervalo[] = [];
  for (let i = 1; i < puntos.length; i++) {
    const a = puntos[i - 1]!.t, b = puntos[i]!.t;
    if (b - a > umbral && !pausas.some(([p0, p1]) => a < p1 && b > p0)) out.push([a, b]);
  }
  return out;
}

const minutos = (s: number) => {
  const total = Math.round(s), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), seg = total % 60;
  const partes = [h ? `${h} ${h === 1 ? "hora" : "horas"}` : "", m ? `${m} ${m === 1 ? "minuto" : "minutos"}` : "", seg || (!h && !m) ? `${seg} ${seg === 1 ? "segundo" : "segundos"}` : ""];
  return partes.filter(Boolean).join(" ");
};

/** Lo que dice la voz al cerrar cada km: el ritmo de ese km y el tiempo total. */
export function textoAvisoKm(km: number, ritmo: number, total: number): string {
  return `Kilómetro ${km}. Ritmo, ${minutos(ritmo)}. Tiempo, ${minutos(total)}.`;
}

/**
 * Convierte la grabación en una actividad y su trazado. El trazado guarda los puntos en bruto (con los huecos) para
 * poder recalcular; las cifras salen de los puntos limpios. null si no hay recorrido (menos de dos puntos o 10 m).
 */
export function terminarGrabacion(g: Grabacion, bruto: readonly PuntoGps[], fin: number, pesoKg: number | null): { actividad: Actividad; trazado: Trazado } | null {
  const pausas = g.pausadaDesde === null ? g.pausas : [...g.pausas, [g.pausadaDesde, fin] as const];
  const huecos = huecosDe(limpiar(bruto), pausas);
  const cortes = [...huecos, ...g.pausas];
  const r = resumirActividad(bruto, { pausas: [...pausas, ...huecos], pesoKg });
  if (!r || r.distancia < 10) return null;
  const actividad: Actividad = {
    id: g.id, perfilId: g.perfilId, deporte: g.deporte, inicio: g.inicio, fin,
    duracion: (fin - g.inicio) / 1000, enMovimiento: r.enMovimiento, distancia: r.distancia, desnivel: r.desnivel.subida,
    kcal: r.kcal, fuente: "gps", nota: "", sensacion: null, parciales: r.parciales, mejoresMarcas: r.mejoresMarcas, actualizado: fin,
  };
  const trazado: Trazado = { id: g.id, perfilId: g.perfilId, puntos: codificarTrazado(bruto, cortes), actualizado: fin };
  return { actividad, trazado };
}
