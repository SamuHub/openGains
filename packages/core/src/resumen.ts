/**
 * Resúmenes al estilo Wrapped: uno por semana (el domingo desde las 20:00), uno por mes (el último día desde las
 * 20:00) y uno por año (el 31 de diciembre desde las 20:00). Se calculan al abrirlos con los datos de las tres áreas
 * y acaban siempre con una frase. Aquí va lo que no depende de la pantalla: los periodos, las cifras y las
 * comparaciones; los días son locales (AAAA-MM-DD) y los pone quien llama.
 */
import { cuenta, e1rm, type OpcionesVolumen, volumenSerie } from "./calculos";
import { semanaDe, sumarDias } from "./comida";
import { tendenciaPeso } from "./energia";
import type { Entrada } from "./estadisticas";
import { type Frase, fraseDelResumen, type TipoResumen } from "./frases";
import { estadoDia } from "./progreso";

export interface PeriodoResumen { tipo: TipoResumen; inicio: string; fin: string }

/** Hora local desde la que se puede abrir el resumen el último día del periodo. */
export const HORA_RESUMEN = 20;
/** Días después del último del periodo en los que Inicio sigue avisando de un resumen sin ver. */
const DIAS_AVISO: Record<TipoResumen, number> = { semana: 2, mes: 6, año: 13 };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const DIAS_SEMANA = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

const ultimoDelMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const dosCifras = (n: number) => String(n).padStart(2, "0");

/** El periodo de un tipo que contiene `dia`. */
export function periodoDe(tipo: TipoResumen, dia: string): PeriodoResumen {
  const a = Number(dia.slice(0, 4)), m = Number(dia.slice(5, 7));
  if (tipo === "año") return { tipo, inicio: `${a}-01-01`, fin: `${a}-12-31` };
  if (tipo === "mes") return { tipo, inicio: `${a}-${dosCifras(m)}-01`, fin: `${a}-${dosCifras(m)}-${ultimoDelMes(a, m)}` };
  const semana = semanaDe(dia);
  return { tipo, inicio: semana[0]!, fin: semana[6]! };
}

export const periodoAnterior = (p: PeriodoResumen) => periodoDe(p.tipo, sumarDias(p.inicio, -1));

/** Días del periodo, del primero al último. */
export function diasDe(p: PeriodoResumen): string[] {
  const out: string[] = [];
  for (let d = p.inicio; d <= p.fin; d = sumarDias(d, 1)) out.push(d);
  return out;
}

/** El último resumen de un tipo que ya se puede abrir (`hora`: la hora local de 0 a 23). */
export function ultimoPeriodo(tipo: TipoResumen, dia: string, hora: number): PeriodoResumen {
  const p = periodoDe(tipo, dia);
  return dia === p.fin && hora >= HORA_RESUMEN ? p : periodoAnterior(p);
}

/** ¿Se puede abrir ya? Un resumen futuro o el periodo en curso antes de las 20:00 del último día, no. */
export function disponible(p: PeriodoResumen, dia: string, hora: number): boolean {
  return dia > p.fin || (dia === p.fin && hora >= HORA_RESUMEN);
}

export const claveResumen = (p: Pick<PeriodoResumen, "tipo" | "inicio">) => `${p.tipo}:${p.inicio}`;

/**
 * El resumen del que avisa Inicio: el más reciente de cada tipo, si aún está en sus días de aviso (2 para la semana,
 * 6 para el mes y 13 para el año) y no se ha visto. Si coinciden, el del año antes que el del mes y este antes que
 * el de la semana.
 */
export function resumenNuevo(dia: string, hora: number, vistos: ReadonlySet<string>): PeriodoResumen | null {
  for (const tipo of ["año", "mes", "semana"] as const) {
    const p = ultimoPeriodo(tipo, dia, hora);
    if (dia <= sumarDias(p.fin, DIAS_AVISO[tipo]) && !vistos.has(claveResumen(p))) return p;
  }
  return null;
}

/**
 * Los últimos resúmenes ya disponibles para volver a abrirlos, del que acaba más tarde al que acaba antes (si acaban
 * el mismo día, el año, el mes y la semana). Sin los que acaban antes de `desde`.
 */
export function resumenesRecientes(dia: string, hora: number, cuantos: Record<TipoResumen, number> = { semana: 4, mes: 3, año: 1 }, desde?: string): PeriodoResumen[] {
  const out: PeriodoResumen[] = [];
  for (const tipo of ["año", "mes", "semana"] as const) {
    let p = ultimoPeriodo(tipo, dia, hora);
    for (let i = 0; i < cuantos[tipo] && (!desde || p.fin >= desde); i++, p = periodoAnterior(p)) out.push(p);
  }
  return out.sort((a, b) => b.fin.localeCompare(a.fin)); // estable: a igual fin queda el orden año, mes, semana
}

/** «Tu semana», «Tu noviembre» o «Tu 2026», con las fechas debajo y una forma corta para las listas («7–13 dic»). */
export function tituloResumen(p: PeriodoResumen): { titulo: string; fechas: string; corto: string } {
  const [a, m, d] = p.inicio.split("-").map(Number) as [number, number, number];
  const mes = MESES[m - 1]!, Mes = mes[0]!.toUpperCase() + mes.slice(1);
  if (p.tipo === "año") return { titulo: `Tu ${a}`, fechas: "Del 1 de enero al 31 de diciembre", corto: String(a) };
  if (p.tipo === "mes") return { titulo: `Tu ${mes}`, fechas: `${Mes} de ${a}`, corto: Mes };
  const [, m2, d2] = p.fin.split("-").map(Number) as [number, number, number];
  return m === m2
    ? { titulo: "Tu semana", fechas: `Del ${d} al ${d2} de ${mes}`, corto: `${d}–${d2} ${MESES_CORTOS[m - 1]}` }
    : { titulo: "Tu semana", fechas: `Del ${d} ${MESES_CORTOS[m - 1]} al ${d2} ${MESES_CORTOS[m2 - 1]}`, corto: `${d} ${MESES_CORTOS[m - 1]}–${d2} ${MESES_CORTOS[m2 - 1]}` };
}

// ------------------------------------------------------------------------------ datos

export interface SesionResumen { id: string; dia: string; hora: number; segundos: number }
export interface ActividadResumen { dia: string; deporte: string; segundos: number; metros: number; desnivel: number }
export interface DiaComidaResumen { dia: string; kcal: number; proteina: number; objetivo: number | null }

export interface DatosResumen {
  periodo: PeriodoResumen;
  /** Sesiones terminadas del periodo y del anterior (para comparar). */
  sesiones: readonly SesionResumen[];
  /** Ejercicios de todas las sesiones hasta el final del periodo: lo de antes sirve para saber qué es récord. */
  entradas: readonly Entrada[];
  /** Actividades del periodo y del anterior. */
  actividades: readonly ActividadResumen[];
  /** Días con comidas del periodo (los días sin registro no vienen). */
  comidas: readonly DiaComidaResumen[];
  tolerancia: number;
  /** Pesadas: cuentan las del periodo y las tres días antes. */
  pesos: readonly { dia: string; kg: number }[];
  op?: OpcionesVolumen;
}

export interface RecordResumen { ejercicioId: string; kg: number; reps: number; e1rm: number; antes: number }
export type FranjaDia = "mañana" | "mediodía" | "tarde" | "noche";

export interface GymDelResumen {
  entrenos: number;
  antes: number;
  segundos: number;
  volumen: number;
  series: number;
  reps: number;
  /** El ejercicio con más series (si empatan, el de más volumen). */
  estrella: { ejercicioId: string; series: number } | null;
  /** El músculo con más series efectivas (1 si es principal, 0,5 si es secundario). */
  musculo: string | null;
  /** Récords del 1RM estimado, del que más sube al que menos. */
  records: RecordResumen[];
  /** Día de la semana (0 = lunes) y franja en los que más se entrena; null con menos de 3 entrenos. */
  diaFavorito: number | null;
  franja: FranjaDia | null;
}

export interface ActividadDelResumen {
  veces: number;
  antes: number;
  metros: number;
  metrosAntes: number;
  segundos: number;
  desnivel: number;
  deportes: { deporte: string; veces: number; segundos: number }[];
  /** La más larga: por distancia si alguna la tiene; si no, por tiempo. */
  masLarga: ActividadResumen | null;
}

export interface ComidaDelResumen {
  dias: number;
  /** Días del periodo hasta su final (para «5 de 7»). */
  total: number;
  mediaKcal: number;
  mediaProteina: number;
  dentro: number;
  conObjetivo: number;
  /** Más días seguidos registrando dentro del periodo. */
  racha: number;
}

export interface DiaResumen { dia: string; gym: boolean; actividad: boolean; comida: boolean }

export interface Resumen {
  periodo: PeriodoResumen;
  dias: DiaResumen[];
  /** Días con entreno o actividad. */
  activos: number;
  gym: GymDelResumen | null;
  actividad: ActividadDelResumen | null;
  comida: ComidaDelResumen | null;
  peso: { ultimo: number; cambio: number } | null;
  frase: Frase;
}

const MAX_SEGUNDOS_SESION = 3 * 3600; // un entreno que se quedó abierto no suma una noche entera

function franjaDe(hora: number): FranjaDia {
  if (hora >= 6 && hora < 12) return "mañana";
  if (hora >= 12 && hora < 16) return "mediodía";
  if (hora >= 16 && hora < 21) return "tarde";
  return "noche";
}

function masRepetido<T>(xs: readonly T[]): T | null {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  let mejor: T | null = null, max = 0;
  for (const [x, k] of n) if (k > max) { mejor = x; max = k; }
  return mejor;
}

const diaSemana = (dia: string) => (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7;

function resumenGym(d: DatosResumen, anterior: PeriodoResumen): GymDelResumen | null {
  const { inicio, fin } = d.periodo;
  const sesionesDe = (a: string, b: string) => d.sesiones.filter((s) => s.dia >= a && s.dia <= b);
  const delPeriodo = new Map(sesionesDe(inicio, fin).map((s) => [s.id, s]));
  const conSeries = new Set(d.entradas.filter((e) => e.series.some(cuenta)).map((e) => e.sesionId));
  const hechas = [...delPeriodo.values()].filter((s) => conSeries.has(s.id));
  if (!hechas.length) return null;

  let volumen = 0, series = 0, reps = 0;
  const porEjercicio = new Map<string, { series: number; volumen: number }>();
  const musculos = new Map<string, number>();
  const mejorAntes = new Map<string, number>();
  const mejorAhora = new Map<string, { kg: number; reps: number; e1rm: number }>();
  for (const e of d.entradas) {
    const enPeriodo = delPeriodo.has(e.sesionId);
    for (const s of e.series) {
      if (!cuenta(s)) continue;
      const conCarga = e.ejercicio.registro === "peso_reps" && (s.kg ?? 0) > 0 && (s.reps ?? 0) > 0;
      const est = conCarga ? e1rm(s.kg!, s.reps!) : 0;
      if (!enPeriodo) {
        if (est > 0) mejorAntes.set(e.ejercicio.id, Math.max(mejorAntes.get(e.ejercicio.id) ?? 0, est));
        continue;
      }
      const v = volumenSerie(s, e.ejercicio, d.op);
      volumen += v; series += 1; reps += s.reps ?? 0;
      const x = porEjercicio.get(e.ejercicio.id) ?? { series: 0, volumen: 0 };
      x.series += 1; x.volumen += v;
      porEjercicio.set(e.ejercicio.id, x);
      if (e.ejercicio.tipo === "fuerza") {
        for (const m of e.ejercicio.principal) musculos.set(m, (musculos.get(m) ?? 0) + 1);
        for (const m of e.ejercicio.secundarios) musculos.set(m, (musculos.get(m) ?? 0) + 0.5);
      }
      if (est > (mejorAhora.get(e.ejercicio.id)?.e1rm ?? 0)) mejorAhora.set(e.ejercicio.id, { kg: s.kg!, reps: s.reps!, e1rm: est });
    }
  }
  const records: RecordResumen[] = [];
  for (const [id, m] of mejorAhora) {
    const antes = mejorAntes.get(id) ?? 0;
    // La primera vez con un ejercicio no es récord (todo lo sería), igual que en el entreno.
    if (antes > 0 && m.e1rm > antes + 1e-9) records.push({ ejercicioId: id, ...m, antes });
  }
  records.sort((a, b) => b.e1rm / b.antes - a.e1rm / a.antes);
  const estrella = [...porEjercicio].sort((a, b) => b[1].series - a[1].series || b[1].volumen - a[1].volumen)[0];
  const musculo = [...musculos].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const tres = hechas.length >= 3;
  return {
    entrenos: hechas.length,
    antes: sesionesDe(anterior.inicio, anterior.fin).filter((s) => conSeries.has(s.id)).length,
    segundos: hechas.reduce((t, s) => t + Math.min(Math.max(0, s.segundos), MAX_SEGUNDOS_SESION), 0),
    volumen, series, reps,
    estrella: estrella ? { ejercicioId: estrella[0], series: estrella[1].series } : null,
    musculo, records,
    diaFavorito: tres ? masRepetido(hechas.map((s) => diaSemana(s.dia))) : null,
    franja: tres ? masRepetido(hechas.map((s) => franjaDe(s.hora))) : null,
  };
}

function resumenActividad(d: DatosResumen, anterior: PeriodoResumen): ActividadDelResumen | null {
  const { inicio, fin } = d.periodo;
  const xs = d.actividades.filter((a) => a.dia >= inicio && a.dia <= fin);
  if (!xs.length) return null;
  const previas = d.actividades.filter((a) => a.dia >= anterior.inicio && a.dia <= anterior.fin);
  const deportes = new Map<string, { veces: number; segundos: number }>();
  for (const a of xs) {
    const x = deportes.get(a.deporte) ?? { veces: 0, segundos: 0 };
    x.veces += 1; x.segundos += a.segundos;
    deportes.set(a.deporte, x);
  }
  const conDistancia = xs.filter((a) => a.metros > 0);
  const masLarga = conDistancia.length
    ? conDistancia.reduce((m, a) => (a.metros > m.metros ? a : m))
    : xs.reduce((m, a) => (a.segundos > m.segundos ? a : m));
  return {
    veces: xs.length,
    antes: previas.length,
    metros: xs.reduce((t, a) => t + a.metros, 0),
    metrosAntes: previas.reduce((t, a) => t + a.metros, 0),
    segundos: xs.reduce((t, a) => t + a.segundos, 0),
    desnivel: xs.reduce((t, a) => t + a.desnivel, 0),
    deportes: [...deportes].map(([deporte, x]) => ({ deporte, ...x })).sort((a, b) => b.veces - a.veces || b.segundos - a.segundos),
    masLarga,
  };
}

function resumenComida(d: DatosResumen, dias: readonly string[]): ComidaDelResumen | null {
  const xs = d.comidas.filter((c) => c.dia >= d.periodo.inicio && c.dia <= d.periodo.fin && c.kcal > 0);
  if (!xs.length) return null;
  const con = new Set(xs.map((c) => c.dia));
  let racha = 0, seguidos = 0;
  for (const dia of dias) { seguidos = con.has(dia) ? seguidos + 1 : 0; racha = Math.max(racha, seguidos); }
  const estados = xs.map((c) => estadoDia(c.kcal, c.objetivo, d.tolerancia));
  return {
    dias: xs.length,
    total: dias.length,
    mediaKcal: xs.reduce((t, c) => t + c.kcal, 0) / xs.length,
    mediaProteina: xs.reduce((t, c) => t + c.proteina, 0) / xs.length,
    dentro: estados.filter((e) => e === "dentro").length,
    conObjetivo: estados.filter((e) => e === "dentro" || e === "fuera").length,
    racha,
  };
}

/** Cambio de la tendencia (recta de las pesadas) en los días del periodo, sin pasar del tiempo entre pesadas. */
function resumenPeso(d: DatosResumen, dias: number): Resumen["peso"] {
  const xs = d.pesos.filter((p) => p.dia >= sumarDias(d.periodo.inicio, -3) && p.dia <= d.periodo.fin).sort((a, b) => a.dia.localeCompare(b.dia));
  if (xs.length < 2) return null;
  const span = (Date.parse(xs.at(-1)!.dia) - Date.parse(xs[0]!.dia)) / 864e5;
  const pendiente = span >= 4 ? tendenciaPeso(xs) : null;
  return pendiente === null ? null : { ultimo: xs.at(-1)!.kg, cambio: pendiente * Math.min(span, dias) };
}

/** Las cifras de un resumen. `hoy`: el último día que cuenta (el periodo en curso no pasa de hoy). */
export function calcularResumen(d: DatosResumen, hoy = d.periodo.fin): Resumen {
  const p = d.periodo;
  const dias = diasDe(p).filter((x) => x <= hoy);
  const anterior = periodoAnterior(p);
  const gym = resumenGym(d, anterior);
  const actividad = resumenActividad(d, anterior);
  const conSeries = new Set(d.entradas.filter((e) => e.series.some(cuenta)).map((e) => e.sesionId));
  const diasGym = new Set(d.sesiones.filter((s) => conSeries.has(s.id)).map((s) => s.dia));
  const diasActividad = new Set(d.actividades.map((a) => a.dia));
  const diasComida = new Set(d.comidas.filter((c) => c.kcal > 0).map((c) => c.dia));
  const porDia = dias.map((dia) => ({ dia, gym: diasGym.has(dia), actividad: diasActividad.has(dia), comida: diasComida.has(dia) }));
  return {
    periodo: p,
    dias: porDia,
    activos: porDia.filter((x) => x.gym || x.actividad).length,
    gym, actividad,
    comida: resumenComida(d, dias),
    peso: resumenPeso(d, dias.length),
    frase: fraseDelResumen(p.tipo, p.inicio),
  };
}

// ------------------------------------------------------------------------------ comparaciones

export const NOMBRE_DIA_SEMANA = DIAS_SEMANA;

/** El volumen levantado en algo que se pueda imaginar; null si es poco para compararlo. */
export function pesoEquivalente(kg: number): { n: number; cosa: string } | null {
  const cosas: [number, string, string][] = [
    [150_000, "ballena azul", "ballenas azules"],
    [6_000, "elefante", "elefantes"],
    [1_500, "coche", "coches"],
    [500, "piano de cola", "pianos de cola"],
  ];
  for (const [peso, una, varias] of cosas) {
    const n = Math.floor(kg / peso);
    if (n >= 2) return { n, cosa: varias };
    if (n === 1 && peso === 500) return { n, cosa: una };
  }
  return null;
}

/** El desnivel acumulado frente a la Torre de Cristal (249 m), el Teide (3.715 m) o el Everest (8.849 m). */
export function alturaEquivalente(metros: number): { veces: number; sitio: string } | null {
  for (const [alto, sitio] of [[8_849, "el Everest"], [3_715, "el Teide"], [249, "la Torre de Cristal"]] as const) {
    if (metros >= alto) return { veces: Math.floor((metros / alto) * 10) / 10, sitio };
  }
  return null;
}

/** Maratones (42,195 km) que caben en la distancia; null si no llega a una. */
export function maratones(metros: number): number | null {
  const n = Math.floor((metros / 42_195) * 10) / 10;
  return n >= 1 ? n : null;
}
