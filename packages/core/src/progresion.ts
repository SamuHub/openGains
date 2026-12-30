import { sumarDias } from "./comida";
import { type Composicion, UMBRAL_ESTABLE, type Variacion } from "./cuerpo";
import { tendenciaPeso } from "./energia";
import type { Registro, Serie } from "./tipos";

/**
 * Progresión durante el entreno: el aviso de que una serie está a un paso del récord. Todo sale del
 * historial; no se guarda nada.
 */
export interface MarcaSerie { kg: number | null; reps: number | null; segundos: number | null }
type SerieMin = Pick<Serie, "kg" | "reps" | "segundos" | "tipo" | "hecha" | "borrado">;

const efectiva = (s: SerieMin) => s.hecha === 1 && !s.borrado && s.tipo !== "calentamiento";
const CON_PESO: Registro[] = ["peso_reps", "lastre"];

/** Salto de peso para subir: las mancuernas suelen ir de 2 en 2 y las kettlebell de 4 en 4. */
export function saltoPeso(material: string): number {
  return material === "Mancuernas" ? 2 : material === "Kettlebell" ? 4 : 2.5;
}

/**
 * A un paso del récord: si la serie que toca se queda a una repetición (o la iguala) de la mejor marca, lo que hace
 * falta para batirla. Con peso, el récord de repeticiones con ese mismo peso (el que anuncia el entreno); por
 * repeticiones, el máximo; por tiempo, el más largo si faltan 10 s o menos. Sin marca previa, nada.
 */
export function aUnPaso(previas: SerieMin[], plan: MarcaSerie, registro: Registro): MarcaSerie | null {
  const hechas = previas.filter(efectiva);
  if (CON_PESO.includes(registro)) {
    const kg = plan.kg ?? 0, reps = plan.reps ?? 0;
    if (reps < 1 || (registro === "peso_reps" && kg <= 0)) return null;
    const r = Math.max(0, ...hechas.filter((s) => Math.abs((s.kg ?? 0) - kg) < 1e-9).map((s) => s.reps ?? 0));
    return r > 0 && (r === reps || r === reps + 1) ? { kg, reps: r + 1, segundos: null } : null;
  }
  if (registro === "reps") {
    const reps = plan.reps ?? 0, r = Math.max(0, ...hechas.map((s) => s.reps ?? 0));
    return reps > 0 && r > 0 && (r === reps || r === reps + 1) ? { kg: null, reps: r + 1, segundos: null } : null;
  }
  if (registro === "tiempo") {
    const seg = plan.segundos ?? 0, r = Math.max(0, ...hechas.map((s) => s.segundos ?? 0));
    return seg > 0 && r > 0 && r - seg >= 0 && r - seg <= 10 ? { kg: null, reps: null, segundos: r } : null;
  }
  return null;
}

/**
 * Lo que se escribe junto a lo tachado en «Anterior»: las repeticiones, o los segundos, con los que la serie que
 * toca bate el récord. Con peso, solo si se va a hacer con los mismos kilos que en «Anterior»: con otros, el número no
 * correspondería a los que se ven.
 */
export function metaRecord(previas: SerieMin[], plan: MarcaSerie, anterior: MarcaSerie | null, registro: Registro): number | null {
  if (!anterior || (CON_PESO.includes(registro) && Math.abs((plan.kg ?? 0) - (anterior.kg ?? 0)) > 1e-9)) return null;
  const paso = aUnPaso(previas, plan, registro);
  return !paso ? null : registro === "tiempo" ? (paso.segundos ?? 0) + 1 : paso.reps;
}

// ------------------------------------------------------------------------------ «Has vuelto»

/** Días sin entrenar a partir de los cuales el siguiente entreno es una vuelta: una semana o más. */
export const UMBRAL_VUELTA = 7;
const DIA_MS = 86_400_000;
const medianoche = (t: number) => new Date(t).setHours(0, 0, 0, 0);

/** Días naturales desde el último entreno de un día anterior a `inicio`; null si no hay ninguno. */
export function diasDesdeUltimo(fechas: number[], inicio: number): number | null {
  const hoy = medianoche(inicio);
  const antes = fechas.filter((f) => medianoche(f) < hoy);
  return antes.length ? Math.round((hoy - medianoche(Math.max(...antes))) / DIA_MS) : null;
}

/**
 * «Has vuelto»: el entreno que empieza en `inicio` llega tras una semana o más sin entrenar. Devuelve los días
 * desde el anterior, o null si no es una vuelta (tampoco lo es el primer entreno de todos).
 */
export function vuelta(fechas: number[], inicio: number, umbral = UMBRAL_VUELTA): number | null {
  const d = diasDesdeUltimo(fechas, inicio);
  return d != null && d >= umbral ? d : null;
}

/** Vuelta reciente para el panel: la del último entreno, si fue en los últimos `ventana` días. */
export function vueltaReciente(fechas: number[], ahora: number, ventana = 7): number | null {
  const pasadas = fechas.filter((f) => f <= ahora);
  if (!pasadas.length) return null;
  const ultimo = Math.max(...pasadas);
  return ahora - ultimo <= ventana * DIA_MS ? vuelta(pasadas, ultimo) : null;
}

// ------------------------------------------------------------------------------ desde el primer día y recomposición

export interface Evolucion { antes: number; ahora: number; desde: number; sesiones: number }

/**
 * Evolución de un ejercicio con la marca de cada sesión (kilos, repeticiones o segundos). Sin `desde`,
 * de la primera sesión a la mejor marca («desde el primer día»); con `desde`, de la mejor marca anterior a esa fecha
 * (o la primera sesión, si no hay ninguna antes) a la mejor de todas. Null con menos de dos sesiones o sin ninguna
 * después de la de partida.
 */
export function evolucionMarca(sesiones: { fecha: number; valores: number[] }[], desde = -Infinity): Evolucion | null {
  const con = sesiones.map((s) => ({ fecha: s.fecha, v: Math.max(0, ...s.valores) })).filter((s) => s.v > 0).sort((a, b) => a.fecha - b.fecha);
  if (con.length < 2) return null;
  const previas = con.filter((s) => s.fecha < desde);
  const base = previas.length ? { fecha: previas.at(-1)!.fecha, v: Math.max(...previas.map((s) => s.v)) } : con[0]!;
  if (!con.some((s) => s.fecha > base.fecha)) return null;
  return { antes: base.v, ahora: Math.max(...con.map((s) => s.v)), desde: base.fecha, sesiones: con.length };
}

/** Ventana y mínimos de la recomposición: hasta 12 semanas, tres medidas con grasa y cuatro semanas entre la primera y la última. */
export const RECOMPOSICION = { semanas: 12, medidas: 3, diasMinimos: 28 } as const;

export interface Recomposicion { desde: string; semanas: number; grasaKg: Variacion; magraKg: Variacion }

/**
 * Recomposición visible: cuánto han cambiado la grasa y la masa magra en kg en las últimas 12 semanas (o desde la
 * primera medida, si hay menos), con la recta de mínimos cuadrados como `tendenciaCuerpo` para que una pesada con más
 * o menos agua pese poco. Null sin tres medidas con grasa o con menos de cuatro semanas entre la primera y la última.
 */
export function recomposicion(medidas: readonly Composicion[], hoy: string): Recomposicion | null {
  const desde = sumarDias(hoy, -7 * RECOMPOSICION.semanas);
  const con = medidas.filter((m) => m.dia >= desde && m.dia <= hoy && m.grasaKg !== null && m.magraKg !== null)
    .sort((x, y) => x.dia.localeCompare(y.dia));
  if (con.length < RECOMPOSICION.medidas) return null;
  const dias = Math.round((Date.parse(`${con.at(-1)!.dia}T12:00:00Z`) - Date.parse(`${con[0]!.dia}T12:00:00Z`)) / 86_400_000);
  if (dias < RECOMPOSICION.diasMinimos) return null;
  const cambio = (campo: "grasaKg" | "magraKg"): Variacion => {
    const diferencia = (tendenciaPeso(con.map((m) => ({ dia: m.dia, kg: m[campo]! }))) ?? 0) * dias;
    return { diferencia, sentido: Math.abs(diferencia) < UMBRAL_ESTABLE[campo] - 1e-9 ? "estable" : diferencia > 0 ? "sube" : "baja" };
  };
  return { desde: con[0]!.dia, semanas: Math.round(dias / 7), grasaKg: cambio("grasaKg"), magraKg: cambio("magraKg") };
}
