import { type GrupoRadar, GRUPOS_RADAR } from "./estadisticas";
import { saltoPeso } from "./progresion";
import type { Serie } from "./tipos";

/**
 * Ligas: el nivel de una persona en un ejercicio frente a gente de su sexo y su peso. Los datos salen de
 * `pipeline/ligas` (catalogo/ligas.json); aquí está el cálculo. No se guarda nada: todo se deriva del historial.
 *
 * Un **rango** es un número de 0 a 18: liga × 3 + división, de Hierro III (0) a Espartano (18, sin divisiones).
 */
export const LIGAS = ["Hierro", "Bronce", "Plata", "Oro", "Platino", "Diamante", "Espartano"] as const;
export const DIVISIONES = ["III", "II", "I"] as const;
export const RANGO_MAXIMO = 18;
/** Lo que cuenta para la liga: lo de las últimas 12 semanas. */
export const VIGENCIA_LIGA = 84 * 86_400_000;
/** Con kilos, a partir de 12 repeticiones ya no se mide fuerza: las de más no suman. */
const TOPE_REPS = 12;

export type Sexo = "male" | "female";
export type NivelLiga = "medida" | "estimada" | "aproximada";

/**
 * Cómo se mide un ejercicio. Con carga: `mult` × kg + `tara` + `fr` × peso corporal, contra `f` × (ancla + `c` × peso
 * corporal). Con escala propia (`esc`): repeticiones o segundos, con los cortes de hombre y de mujer.
 */
export interface MedidaLiga {
  u: "kg" | "reps" | "s";
  nivel: NivelLiga;
  /** Cómo se apunta el peso (clave de `pesos`). */
  peso?: string;
  ancla?: string; f?: number; c?: number; fr?: number; mult?: number; tara?: number;
  esc?: [number[], number[]];
}
export interface IndiceLigas {
  anclas: Record<string, Record<Sexo, { pc: number[]; p: number[][] }>>;
  /** El texto del teclado para cada forma de apuntar el peso. */
  pesos: Record<string, string>;
  ejercicios: Record<string, MedidaLiga>;
}
export interface PersonaLiga { sexo: Sexo; pesoCorporal: number }
type SerieLiga = Pick<Serie, "kg" | "reps" | "segundos" | "tipo" | "hecha"> & { borrado?: 0 | 1 };

export const ligaDe = (rango: number) => Math.min(6, Math.floor(rango / 3));
export const divisionDe = (rango: number) => (rango >= RANGO_MAXIMO ? null : DIVISIONES[rango % 3]!);
/** «Oro II», «Espartano». */
export const nombreRango = (rango: number) => [LIGAS[ligaDe(rango)], divisionDe(rango)].filter(Boolean).join(" ");

/** 1RM de Epley como factor del peso: una repetición es el propio peso. */
const epley = (reps: number) => (reps <= 1 ? 1 : 1 + reps / 30);

function corteAncla(t: { pc: number[]; p: number[][] }, pc: number): number[] {
  const { pc: xs, p } = t, n = xs.length - 1;
  if (pc <= xs[0]!) return p[0]!;
  if (pc >= xs[n]!) return p[n]!;
  const i = xs.findIndex((x) => x > pc), a = (pc - xs[i - 1]!) / (xs[i]! - xs[i - 1]!);
  return p[i - 1]!.map((u, k) => u + (p[i]![k]! - u) * a);
}

/** Los seis cortes, de Bronce a Espartano, en la misma medida que `valorLiga`. */
export function cortesLiga(m: MedidaLiga, anclas: IndiceLigas["anclas"], { sexo, pesoCorporal: pc }: PersonaLiga): number[] | null {
  if (m.esc) return m.esc[sexo === "male" ? 0 : 1];
  const t = m.ancla && anclas[m.ancla]?.[sexo];
  return t ? corteAncla(t, pc).map((v) => (m.f ?? 1) * (v + (m.c ?? 0) * pc)) : null;
}

/** Lo que vale una serie para la liga (0 si no cuenta). */
export function valorLiga(m: MedidaLiga, s: SerieLiga, pc: number): number {
  if (s.hecha !== 1 || s.borrado || s.tipo === "calentamiento") return 0;
  if (m.esc) return (m.u === "s" ? s.segundos : s.reps) ?? 0;
  const reps = s.reps ?? 0, mult = m.mult ?? 1, propio = (m.fr ?? 0) * pc;
  if (reps < 1) return 0;
  if (!mult) return propio * (1 + reps / 30);
  if (!propio && !((s.kg ?? 0) > 0)) return 0;
  return Math.max(0, mult * (s.kg ?? 0) + (m.tara ?? 0) + propio) * epley(propio ? reps : Math.min(reps, TOPE_REPS));
}

/** Donde empieza un rango. Las divisiones son tercios iguales; las de Hierro, desde la mitad del corte de Bronce. */
function inicioRango(cortes: readonly number[], rango: number): number {
  const k = ligaDe(rango);
  if (k === 6) return cortes[5]!;
  const a = k ? cortes[k - 1]! : cortes[0]! / 2;
  return a + ((cortes[k]! - a) * (rango % 3)) / 3;
}

/** El rango de un valor, o null si no hay nada que medir. */
export function rangoDe(cortes: readonly number[], valor: number): number | null {
  if (!(valor > 0)) return null;
  let r = 0;
  while (r < RANGO_MAXIMO && valor >= inicioRango(cortes, r + 1) - 1e-9) r++;
  return r;
}

/** Lo que falta para el siguiente rango: kilos a las mismas repeticiones, repeticiones, segundos o kilos de ayuda de menos. */
export interface FaltaLiga { cantidad: number; unidad: "kg" | "reps" | "s" | "ayuda"; rango: number }

function faltaPara(m: MedidaLiga, cortes: readonly number[], s: SerieLiga, rango: number, pc: number, material: string): FaltaLiga | null {
  if (rango >= RANGO_MAXIMO) return null;
  const valor = valorLiga(m, s, pc);
  // En las escalas de pocas repeticiones, dos rangos pueden empezar en la misma: se dice el que se alcanza de verdad.
  let meta = rango + 1;
  const T = inicioRango(cortes, meta);
  const hasta = (n: number, unidad: FaltaLiga["unidad"], nuevo: number): FaltaLiga => {
    while (meta < RANGO_MAXIMO && nuevo >= inicioRango(cortes, meta + 1) - 1e-9) meta++;
    return { cantidad: n, unidad, rango: meta };
  };
  if (m.esc) {
    const n = Math.max(1, Math.ceil(T - valor - 1e-9));
    return hasta(n, m.u === "s" ? "s" : "reps", valor + n);
  }
  const mult = m.mult ?? 1, reps = s.reps ?? 0, propio = (m.fr ?? 0) * pc;
  // Con el peso del cuerpo y sin lastre todavía, lo siguiente son más repeticiones.
  if (!mult || (mult > 0 && propio && !(s.kg ?? 0))) {
    const n = Math.max(1, Math.ceil(30 * (T / propio - 1) - reps - 1e-9));
    return hasta(n, "reps", valorLiga(m, { ...s, reps: reps + n }, pc));
  }
  const kg = s.kg ?? 0, F = epley(propio ? reps : Math.min(reps, TOPE_REPS)), paso = saltoPeso(material);
  const dif = Math.abs((T / F - propio - (m.tara ?? 0)) / mult - kg);
  const n = Math.max(1, Math.ceil(dif / paso - 1e-9)) * paso;
  if (mult < 0 && n >= kg) { // sin ayuda ya es otro ejercicio (y 0 kg no se puede apuntar): toca hacer más repeticiones
    const r = Math.max(1, Math.ceil(30 * (T / Math.max(1, propio + mult * kg) - 1) - reps - 1e-9));
    return hasta(r, "reps", valorLiga(m, { ...s, reps: reps + r }, pc));
  }
  return hasta(n, mult < 0 ? "ayuda" : "kg", valorLiga(m, { ...s, kg: kg + Math.sign(mult) * n }, pc));
}

export interface CaminoLiga { serie: SerieLiga; /** Lo que ya dice `falta`: el mismo esfuerzo que la mejor serie, con lo que le falta. */ directo: boolean }

/** Separación entre opciones y cuántas se dan a cada lado de la directa: así se ven distintas y la lista es corta. */
const SALTO_REPS = 2, POR_LADO = 2;
/** Con el peso del cuerpo no hay tope que cuente; más de 30 ya no es una propuesta. */
const REPS_MAXIMAS = 30;

/**
 * Las series con las que se llega al rango de `falta`, de menos a más peso (o de más a menos ayuda). La directa está
 * siempre: la mejor serie con lo que le falta. El resto solo existe cuando se puede cambiar el peso: para cada uno, las
 * repeticiones justas. Con el peso de ahora se da siempre, si se puede: es lo más fácil de probar.
 */
export function caminosLiga(m: MedidaLiga, anclas: IndiceLigas["anclas"], persona: PersonaLiga, s: SerieLiga, falta: FaltaLiga, material: string): CaminoLiga[] {
  const cortes = cortesLiga(m, anclas, persona);
  if (!cortes) return [];
  const pc = persona.pesoCorporal, mult = m.mult ?? 1, propio = !!m.fr, kg = s.kg ?? 0, reps = s.reps ?? 0, { cantidad: n, unidad } = falta;
  const tope = propio ? REPS_MAXIMAS : TOPE_REPS;
  const meta: SerieLiga = unidad === "s" ? { ...s, segundos: (s.segundos ?? 0) + n } : unidad === "reps" ? { ...s, reps: reps + n }
    : { ...s, kg: kg + (unidad === "ayuda" ? -n : n), reps: propio ? reps : Math.min(reps, TOPE_REPS) };
  const directo = { serie: meta, directo: true };
  if (m.esc || !mult) return [directo];

  const T = inicioRango(cortes, falta.rango) - 1e-9, paso = saltoPeso(material) * Math.sign(mult), kgMeta = meta.kg ?? 0;
  const justas = (peso: number): SerieLiga | null => {
    // Sin lastre se puede; 0 kg en lo demás, o sin ayuda, es otro ejercicio.
    if (peso < 0 || (!peso && !(propio && mult > 0))) return null;
    for (let r = 1; r <= tope; r++) if (valorLiga(m, { ...s, kg: peso, reps: r }, pc) >= T) return { ...s, kg: peso, reps: r };
    return null;
  };
  const lado = (sentido: 1 | -1) => {
    const out: SerieLiga[] = [];
    let ultimas = meta.reps ?? 0;
    for (let i = 1; i <= 60 && out.length < POR_LADO; i++) {
      const x = justas(kgMeta + sentido * i * paso);
      if (!x) break;
      const esAhora = Math.abs((x.kg ?? 0) - kg) < 1e-9;
      if (!esAhora && Math.abs((x.reps ?? 0) - ultimas) < SALTO_REPS) continue;
      if (sentido > 0 && (x.reps ?? 0) >= ultimas) continue;
      if (esAhora && out.at(-1)?.reps === x.reps) out.pop(); // las mismas repeticiones con menos peso
      out.push(x);
      ultimas = x.reps ?? 0;
    }
    return out;
  };
  const faciles = lado(-1), ahora = justas(kg);
  if (ahora && Math.abs(kg - kgMeta) > 1e-9 && !faciles.some((x) => x.kg === ahora.kg)) faciles.splice(-1, 1, ahora);
  return [...faciles.reverse().map((serie) => ({ serie, directo: false })), directo, ...lado(1).map((serie) => ({ serie, directo: false }))];
}

export interface MejorLiga { rango: number; serie: SerieLiga; fecha: number }
export interface EstadoLiga {
  /** La liga de ahora: la mejor serie de las últimas 12 semanas. Null si está en pausa. */
  actual: MejorLiga | null;
  /** La más alta de todo el historial, con el peso corporal de ahora. */
  maxima: MejorLiga;
  falta: FaltaLiga | null;
}

function mejor(m: MedidaLiga, cortes: readonly number[], sesiones: readonly { fecha: number; series: readonly SerieLiga[] }[], pc: number): MejorLiga | null {
  let out: MejorLiga | null = null, max = 0;
  for (const { fecha, series } of sesiones) for (const serie of series) {
    const v = valorLiga(m, serie, pc), rango = v > max ? rangoDe(cortes, v) : null;
    if (rango !== null) { max = v; out = { rango, serie, fecha }; }
  }
  return out;
}

/** La liga de una persona en un ejercicio. Null si el ejercicio no tiene liga o no hay ninguna serie que cuente. */
export function estadoLiga(m: MedidaLiga | undefined, anclas: IndiceLigas["anclas"], persona: PersonaLiga,
  sesiones: readonly { fecha: number; series: readonly SerieLiga[] }[], ahora: number, material = ""): EstadoLiga | null {
  const cortes = m && cortesLiga(m, anclas, persona);
  if (!m || !cortes) return null;
  const pc = persona.pesoCorporal, maxima = mejor(m, cortes, sesiones, pc);
  if (!maxima) return null;
  const actual = mejor(m, cortes, sesiones.filter((s) => s.fecha >= ahora - VIGENCIA_LIGA), pc);
  return { actual, maxima, falta: actual && faltaPara(m, cortes, actual.serie, actual.rango, pc, material) };
}

/**
 * Lo que sube una serie recién marcada. `completo` cuando cambia de liga (la forja); si no, es un aviso: una división
 * más, o la liga con la que se empieza en un ejercicio nuevo o que estaba en pausa.
 */
export interface AscensoLiga { de: number | null; a: number; completo: boolean }

/** Compara la serie con lo vigente: las sesiones de antes y las otras series de la de hoy. Null si no sube. */
export function ascensoLiga(m: MedidaLiga | undefined, anclas: IndiceLigas["anclas"], persona: PersonaLiga,
  antes: readonly { fecha: number; series: readonly SerieLiga[] }[], hoy: readonly SerieLiga[], serie: SerieLiga, ahora: number): AscensoLiga | null {
  const cortes = m && cortesLiga(m, anclas, persona), pc = persona.pesoCorporal;
  const a = m && cortes ? rangoDe(cortes, valorLiga(m, serie, pc)) : null;
  if (!m || !cortes || a === null) return null;
  const previo = mejor(m, cortes, antes.filter((s) => s.fecha >= ahora - VIGENCIA_LIGA), pc);
  const de = Math.max(previo?.rango ?? -1, mejor(m, cortes, [{ fecha: ahora, series: hoy }], pc)?.rango ?? -1);
  return a <= de ? null : { de: de < 0 ? null : de, a, completo: !!previo && ligaDe(a) > ligaDe(de) };
}

/** Lo que hay que apuntar para entrar en cada liga, de Bronce a Espartano: kilos a esas repeticiones, repeticiones o segundos. */
export function escaleraLiga(m: MedidaLiga, anclas: IndiceLigas["anclas"], persona: PersonaLiga, reps: number): { valor: number; unidad: FaltaLiga["unidad"] }[] | null {
  const cortes = cortesLiga(m, anclas, persona);
  if (!cortes) return null;
  const mult = m.mult ?? 1, propio = (m.fr ?? 0) * persona.pesoCorporal;
  return cortes.map((T) => {
    if (m.esc) return { valor: Math.ceil(T), unidad: m.u === "s" ? "s" : "reps" };
    // Con lastre o ayuda, una repetición vale justo el peso movido (Epley): para pasar de ahí hacen falta dos.
    const solo = { valor: Math.max(mult && T > propio ? 2 : 1, Math.ceil(30 * (T / propio - 1) - 1e-9)), unidad: "reps" as const };
    if (!mult) return solo;
    const kg = (T / epley(propio ? reps : Math.min(reps, TOPE_REPS)) - propio - (m.tara ?? 0)) / mult;
    // Sin lastre o sin ayuda ya puede valer la liga: se dicen las repeticiones con el peso del cuerpo.
    if (propio && (mult > 0 ? kg <= 0 : kg < 0.5)) return solo;
    return { valor: Math.max(0, mult < 0 ? Math.floor(kg * 2) / 2 : Math.ceil(kg * 2) / 2), unidad: mult < 0 ? "ayuda" : "kg" };
  });
}

const PESO_NIVEL: Record<NivelLiga, number> = { medida: 3, estimada: 2, aproximada: 1 };
/** Ejercicios que cuentan para la liga de un grupo: los tres mejores, para que probar uno nuevo no la baje. */
const POR_GRUPO = 3;

/**
 * Liga de cada grupo muscular (los del radar) y general. La de un grupo es la media de sus tres mejores ejercicios, y
 * pesan más los que tienen datos medidos; la general, la media de los grupos con liga.
 */
export function ligasPorGrupo(ejercicios: readonly { rango: number; nivel: NivelLiga; principal: readonly string[] }[]):
  { general: number | null; grupos: Partial<Record<GrupoRadar, number>> } {
  const grupos: Partial<Record<GrupoRadar, number>> = {}, medias: number[] = [];
  for (const g of GRUPOS_RADAR) {
    const suyos = ejercicios.filter((e) => e.principal.some((m) => (g.musculos as readonly string[]).includes(m)))
      .sort((a, b) => b.rango - a.rango || PESO_NIVEL[b.nivel] - PESO_NIVEL[a.nivel]).slice(0, POR_GRUPO);
    if (!suyos.length) continue;
    const total = suyos.reduce((n, e) => n + PESO_NIVEL[e.nivel], 0);
    const media = suyos.reduce((n, e) => n + e.rango * PESO_NIVEL[e.nivel], 0) / total;
    medias.push(media);
    grupos[g.id] = Math.round(media);
  }
  return { general: medias.length ? Math.round(medias.reduce((a, b) => a + b, 0) / medias.length) : null, grupos };
}
