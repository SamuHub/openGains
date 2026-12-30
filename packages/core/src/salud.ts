/**
 * Salud del iPhone. Una PWA no puede leer Salud: lo envía la app HealthySync con su contrato
 * (`POST /api/apple-health/sync`, versión 2, https://github.com/megabyte0x/healthysync/blob/main/backend/UPLOAD_API.md).
 * De todo lo que manda, OpenGains guarda los pasos, la distancia andando o corriendo, los pisos subidos (sin reloj) y
 * el peso y la grasa de la báscula, y cuenta cada tipo que llega (guardado o no) para saber qué envía de verdad el iPhone.
 */

/** Lo que se suma por días (Movimiento). */
export const TIPOS_MOVIMIENTO = ["pasos", "metros", "pisos"] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];
/** Lo que mide la báscula: el peso en kg y la grasa en %. */
export const TIPOS_BASCULA = ["peso", "grasa"] as const;
export type TipoSalud = TipoMovimiento | (typeof TIPOS_BASCULA)[number];
export const esDeBascula = (t: TipoSalud): boolean => (TIPOS_BASCULA as readonly string[]).includes(t);

/** Una muestra de Salud. `diario`: resumen del día (suma o media) que ya hizo HealthKit, sin solapes entre orígenes. */
export interface MuestraSalud {
  id: string;
  tipo: TipoSalud;
  valor: number;
  /** Milisegundos. */
  inicio: number;
  fin: number;
  /** App o aparato que la registró (el iPhone, un reloj…). */
  fuente: string;
  diario: boolean;
}

/** Un tipo de registro recibido en un envío, tal como lo nombra HealthySync, y cuántas veces llegó. */
export interface TipoVisto {
  tipo: string;
  unidad: string;
  veces: number;
  /** Si OpenGains lo guarda (las muestras de un tipo guardado que no se entienden cuentan como no guardadas). */
  guardado: boolean;
}

export interface LoteSalud {
  dispositivo: string;
  /** Zona horaria del iPhone (IANA), para saber a qué día pertenece cada muestra; null si no la manda o no vale. */
  zona: string | null;
  muestras: MuestraSalud[];
  /** Ids de muestras borradas en Salud. */
  borrados: string[];
  /** Registros que no se guardan (otros tipos, entrenos o muestras que no se entienden). */
  ignorados: number;
  tipos: TipoVisto[];
}

/** Tope de registros por envío: HealthySync manda lotes de 100 como mucho. */
export const LIMITE_LOTE_SALUD = 2000;

/**
 * Tipos que se guardan, por su nombre normalizado (`normalizarTipo`), con las unidades que acepta (y su factor) y los
 * valores creíbles de una muestra (en las que se suman, el máximo de un día entero).
 */
const TIPOS: Record<string, { tipo: TipoSalud; unidades: Record<string, number>; minimo?: number; maximo: number }> = {
  stepcount: { tipo: "pasos", unidades: { count: 1 }, maximo: 200_000 },
  distancewalkingrunning: { tipo: "metros", unidades: { m: 1, km: 1000 }, maximo: 300_000 },
  flightsclimbed: { tipo: "pisos", unidades: { count: 1 }, maximo: 2000 },
  bodymass: { tipo: "peso", unidades: { kg: 1 }, minimo: 20, maximo: 400 },
  bodyfatpercentage: { tipo: "grasa", unidades: { percent: 1, "%": 1, fraction: 100 }, minimo: 2, maximo: 75 },
};

/**
 * Nombre de tipo sin forma: la documentación de HealthySync no da la lista y puede llegar como `step_count`,
 * `stepCount` o `HKQuantityTypeIdentifierStepCount`. Todas quedan en `stepcount`.
 */
export const normalizarTipo = (t: string) => t.replace(/^HKQuantityTypeIdentifier/i, "").replace(/[^a-z0-9]/gi, "").toLowerCase();

/** ¿Es una zona horaria IANA que entiende este motor? */
export function zonaValida(z: unknown): z is string {
  if (typeof z !== "string" || !z || z.length > 64) return false;
  try { new Intl.DateTimeFormat("en-CA", { timeZone: z }); return true; } catch { return false; }
}

/**
 * Función que da el día (AAAA-MM-DD) de un instante en una zona horaria. Reutiliza el formateador y recuerda cada
 * cuarto de hora ya visto: con un año de muestras se llama miles de veces.
 */
export function diaEnZona(zona: string): (t: number) => string {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" });
  const vistos = new Map<number, string>();
  return (t) => {
    const cuarto = Math.floor(t / 900_000);
    let dia = vistos.get(cuarto);
    if (dia === undefined) vistos.set(cuarto, (dia = f.format(cuarto * 900_000)));
    return dia;
  };
}

const DESDE = Date.UTC(2000, 0, 1);
const UN_DIA = 86_400_000;

const texto = (x: unknown, max: number): string | null =>
  typeof x === "string" && x.trim().length > 0 && x.length <= max ? x : null;
const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function fecha(x: unknown, ahora: number): number | null {
  if (typeof x !== "string") return null;
  const t = Date.parse(x);
  return Number.isFinite(t) && t >= DESDE && t <= ahora + UN_DIA ? t : null;
}

function muestra(m: unknown, ahora: number): MuestraSalud | null {
  if (!esObjeto(m)) return null;
  const id = texto(m.id, 200);
  const def = typeof m.type === "string" ? TIPOS[normalizarTipo(m.type)] : undefined;
  if (!id || !def || typeof m.unit !== "string") return null;
  const factor = def.unidades[m.unit];
  let valor = typeof m.value === "number" && factor !== undefined ? m.value * factor : NaN;
  // HealthKit da los porcentajes como fracción (0,22): si llega así con la unidad «percent», se pasa a 22.
  if (def.tipo === "grasa" && valor > 0 && valor < 1) valor *= 100;
  if (!Number.isFinite(valor) || valor < (def.minimo ?? 0) || valor > def.maximo) return null;
  const inicio = fecha(m.start_at, ahora), fin = fecha(m.end_at, ahora);
  if (inicio === null || fin === null || fin < inicio || fin - inicio > UN_DIA + 3_600_000) return null;
  const fuente = (texto(m.source_bundle_id, 200) ?? texto(m.source_name, 200) ?? "").slice(0, 200);
  const diario = esObjeto(m.metadata) && (m.metadata.aggregation === "daily_sum" || m.metadata.aggregation === "daily_average");
  return { id, tipo: def.tipo, valor, inicio, fin, fuente, diario };
}

/**
 * Lee un envío de HealthySync. Devuelve null si el envío entero está mal (y la API responde 400). Una muestra suelta
 * que no se entiende se ignora en vez de rechazar el lote: un 400 lo dejaría atascado en la cola del iPhone.
 */
export function leerLoteHealthySync(cuerpo: unknown, dispositivoCabecera?: string | null, ahora = Date.now()): LoteSalud | null {
  if (!esObjeto(cuerpo)) return null;
  const dispositivo = texto(cuerpo.device_id, 128) ?? texto(dispositivoCabecera, 128);
  if (!dispositivo) return null;
  if (cuerpo.schema_version !== undefined && cuerpo.schema_version !== 1 && cuerpo.schema_version !== 2) return null;
  const lista = (x: unknown) => (x === undefined || x === null ? [] : Array.isArray(x) ? x : null);
  const metricas = lista(cuerpo.metrics), entrenos = lista(cuerpo.workouts), borrados = lista(cuerpo.deletions);
  if (!metricas || !entrenos || !borrados) return null;
  if (metricas.length + entrenos.length + borrados.length > LIMITE_LOTE_SALUD) return null;

  // Un mismo id dos veces en el lote: vale la última (y la base no admite escribir una fila dos veces a la vez).
  const porId = new Map<string, MuestraSalud>();
  const tipos = new Map<string, TipoVisto>();
  const ver = (tipo: string, unidad: string, guardado: boolean) => {
    const clave = `${tipo}\u0000${unidad}\u0000${guardado}`;
    const t = tipos.get(clave);
    if (t) t.veces++;
    else tipos.set(clave, { tipo, unidad, veces: 1, guardado });
  };
  const nombre = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim().slice(0, 100) : "?");
  let ignorados = entrenos.length;
  for (const m of metricas) {
    const r = muestra(m, ahora);
    if (r) porId.set(r.id, r);
    else ignorados++;
    ver(nombre(esObjeto(m) ? m.type : null), esObjeto(m) ? nombre(m.unit) : "?", !!r);
  }
  for (const w of entrenos) {
    const o = esObjeto(w) ? w : {};
    ver(`workout:${nombre(o.activity_type ?? o.workout_type ?? o.activity ?? o.type)}`, "", false);
  }
  const ids = borrados
    .filter((b): b is Record<string, unknown> => esObjeto(b) && b.kind !== "workout")
    .map((b) => texto(b.id, 200))
    .filter((id): id is string => id !== null);
  const zona = zonaValida(cuerpo.timezone) ? cuerpo.timezone : null;
  return { dispositivo, zona, muestras: [...porId.values()], borrados: [...new Set(ids)], ignorados, tipos: [...tipos.values()] };
}

/** Minutos que pueden separar el peso y la grasa de una misma pesada. */
const MISMA_PESADA = 10 * 60_000;

/** Lo que Salud dice de un día: la pesada que cuenta. */
export interface PesadaSalud { dia: string; kg: number; grasaPct: number | null }

/**
 * La pesada de cada día a partir de las muestras de la báscula: la primera del día, que es la de en ayunas. Si alguna
 * lleva grasa, la primera que la lleve: una pesada sin contacto de los pies no mide la composición. Los resúmenes
 * diarios (medias) solo valen si ese día no hay lecturas sueltas.
 */
export function pesadasPorDia(muestras: readonly Omit<MuestraSalud, "fuente" | "id">[], diaDe: (t: number) => string): PesadaSalud[] {
  const dias = new Map<string, { pesos: typeof muestras[number][]; grasas: typeof muestras[number][] }>();
  for (const m of muestras) {
    if (!esDeBascula(m.tipo)) continue;
    const dia = diaDe(m.inicio);
    let d = dias.get(dia);
    if (!d) dias.set(dia, (d = { pesos: [], grasas: [] }));
    (m.tipo === "peso" ? d.pesos : d.grasas).push(m);
  }
  const r: PesadaSalud[] = [];
  for (const [dia, d] of dias) {
    const sueltas = d.pesos.filter((p) => !p.diario);
    const pesos = (sueltas.length ? sueltas : d.pesos).sort((a, b) => a.inicio - b.inicio);
    if (!pesos.length) continue;
    const grasaDe = (p: typeof muestras[number]) => d.grasas
      .filter((g) => g.diario === p.diario && Math.abs(g.inicio - p.inicio) <= MISMA_PESADA)
      .sort((a, b) => Math.abs(a.inicio - p.inicio) - Math.abs(b.inicio - p.inicio))[0]?.valor ?? null;
    const elegida = pesos.find((p) => grasaDe(p) !== null) ?? pesos[0]!;
    r.push({ dia, kg: elegida.valor, grasaPct: grasaDe(elegida) });
  }
  return r.sort((a, b) => a.dia.localeCompare(b.dia));
}

/** Estado de la conexión con HealthySync que ve Perfil, con los tipos recibidos hasta ahora (de más a menos veces). */
export interface ConexionSalud { conectado: boolean; creado: number | null; ultimoEnvio: number | null; tipos: TipoVisto[] }

/** Totales de un día que guarda la API: para leer un año sin bajar las muestras sueltas. */
export interface DiaSalud {
  dia: string;
  pasos: number;
  /** Metros andando o corriendo (0 si Salud no manda distancia ese día). */
  metros: number;
  /** Pisos subidos; null si ese día no llegó ninguno. */
  pisos: number | null;
}
export interface RespuestaDias { dias: DiaSalud[] }

/** Periodo máximo de días que se puede pedir de una vez (un año y algo, para la cuadrícula del año). */
export const DIAS_MAX_RESUMEN = 400;

/** Lo que la web lee de la API: las muestras de un periodo, sin ids. */
export type MuestraLeida = Omit<MuestraSalud, "id">;
export interface RespuestaMuestras { muestras: MuestraLeida[] }

/** Periodo máximo que se puede pedir de una vez. */
export const DIAS_MAX_MUESTRAS = 62;
