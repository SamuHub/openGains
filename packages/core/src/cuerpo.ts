import { semanaDe, sumarDias } from "./comida";
import { tendenciaPeso } from "./energia";
import type { MedidaPeso } from "./peso";

/** Una medida de peso con la composición de la báscula. Nutrición manda los decimales como texto. */
export interface MedidaCuerpo extends MedidaPeso {
  body_fat_pct?: string | number | null;
  body_water_pct?: string | number | null;
  muscle_pct?: string | number | null;
  bone_kg?: string | number | null;
  bmr_kcal?: number | null;
  amr_kcal?: number | null;
  /** «health» si el peso y la grasa han llegado de Salud; null si se escribieron a mano. */
  source?: string | null;
}

export interface Composicion {
  dia: string;
  kg: number;
  grasaPct: number | null;
  /** Peso × grasa %. */
  grasaKg: number | null;
  /** Todo lo que no es grasa (músculo, agua, hueso y órganos): peso − grasa. */
  magraKg: number | null;
  aguaPct: number | null;
  musculoPct: number | null;
  huesoKg: number | null;
  /** Con la altura; no se guarda. */
  imc: number | null;
  /** Gastos que calcula la báscula: se enseñan en el detalle, nunca entran en el gasto de la app. */
  bmr: number | null;
  amr: number | null;
}

const cifra = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Índice de masa corporal, o null sin altura o peso válidos. */
export function imc(kg: number, alturaCm: number | null | undefined): number | null {
  if (!(kg > 0) || !alturaCm || !(alturaCm > 0)) return null;
  const m = alturaCm / 100;
  return kg / (m * m);
}

/** La medida en números, con los kg de grasa y de masa magra si hay grasa %. Null si el peso no es válido. */
export function composicion(m: MedidaCuerpo, alturaCm?: number | null): Composicion | null {
  const kg = cifra(m.weight_kg);
  if (kg === null) return null;
  const grasaPct = cifra(m.body_fat_pct);
  const grasaKg = grasaPct === null || grasaPct >= 100 ? null : kg * grasaPct / 100;
  return {
    dia: m.measured_on, kg,
    grasaPct: grasaKg === null ? null : grasaPct, grasaKg, magraKg: grasaKg === null ? null : kg - grasaKg,
    aguaPct: cifra(m.body_water_pct), musculoPct: cifra(m.muscle_pct), huesoKg: cifra(m.bone_kg),
    imc: imc(kg, alturaCm), bmr: cifra(m.bmr_kcal), amr: cifra(m.amr_kcal),
  };
}

/**
 * Lo que tiene que cambiar algo entre dos medidas para no darlo por «estable». La bioimpedancia varía de un día a otro
 * con lo que se ha bebido o entrenado, así que la grasa necesita moverse más que su error habitual (cerca de un punto).
 * Son estimaciones de partida: se ajustarán con las pesadas reales.
 */
export const UMBRAL_ESTABLE = { kg: 0.3, grasaPct: 1, grasaKg: 0.8, magraKg: 0.8 } as const;

export type Sentido = "sube" | "baja" | "estable";
export interface Variacion { diferencia: number; sentido: Sentido }
export type CambioCuerpo = { [K in keyof typeof UMBRAL_ESTABLE]: Variacion | null } & { dias: number };

const variacion = (antes: number | null, ahora: number | null, umbral: number): Variacion | null => {
  if (antes === null || ahora === null) return null;
  const diferencia = ahora - antes;
  // Un margen mínimo para que 0,3 − 0,0000001 por el redondeo de coma flotante no cambie el resultado.
  return { diferencia, sentido: Math.abs(diferencia) < umbral - 1e-9 ? "estable" : diferencia > 0 ? "sube" : "baja" };
};

/** Cambio de `anterior` a `actual`: cada cifra con su diferencia y su sentido, o null si falta en alguna de las dos. */
export function cambioCuerpo(anterior: Composicion, actual: Composicion): CambioCuerpo {
  const dias = Math.round((Date.parse(`${actual.dia}T12:00:00Z`) - Date.parse(`${anterior.dia}T12:00:00Z`)) / 86_400_000);
  return {
    dias,
    kg: variacion(anterior.kg, actual.kg, UMBRAL_ESTABLE.kg),
    grasaPct: variacion(anterior.grasaPct, actual.grasaPct, UMBRAL_ESTABLE.grasaPct),
    grasaKg: variacion(anterior.grasaKg, actual.grasaKg, UMBRAL_ESTABLE.grasaKg),
    magraKg: variacion(anterior.magraKg, actual.magraKg, UMBRAL_ESTABLE.magraKg),
  };
}

/** Media de varias medidas: cada cifra, con las medidas que la tienen. El día es el de la última. */
export function mediaCuerpo(medidas: readonly Composicion[]): Composicion | null {
  const ultima = [...medidas].sort((a, b) => a.dia.localeCompare(b.dia)).at(-1);
  if (!ultima) return null;
  const media = (k: Exclude<keyof Composicion, "dia">) => {
    const v = medidas.map((m) => m[k]).filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  return {
    dia: ultima.dia, kg: media("kg")!, grasaPct: media("grasaPct"), grasaKg: media("grasaKg"), magraKg: media("magraKg"),
    aguaPct: media("aguaPct"), musculoPct: media("musculoPct"), huesoKg: media("huesoKg"), imc: media("imc"), bmr: media("bmr"), amr: media("amr"),
  };
}

/**
 * Cambio de la media de la semana de la última medida frente a la de la semana anterior con medidas. Con la
 * báscula automática puede haber varias pesadas por semana, y de un día a otro lo que más cambia es el agua. Null si
 * todas las medidas son de la misma semana.
 */
export function cambioSemanal(medidas: readonly Composicion[]): { cambio: CambioCuerpo; lunesAnterior: string } | null {
  const porSemana = new Map<string, Composicion[]>();
  for (const m of medidas) {
    const lunes = semanaDe(m.dia)[0]!;
    porSemana.set(lunes, [...(porSemana.get(lunes) ?? []), m]);
  }
  const lunes = [...porSemana.keys()].sort();
  const actual = lunes.at(-1), anterior = lunes.at(-2);
  if (!actual || !anterior) return null;
  return { cambio: cambioCuerpo(mediaCuerpo(porSemana.get(anterior)!)!, mediaCuerpo(porSemana.get(actual)!)!), lunesAnterior: anterior };
}

export interface SemanaCuerpo { lunes: string; medida: Composicion | null }

/**
 * Evolución semana a semana: las `semanas` últimas semanas, de lunes a domingo y hasta la de `hoy`, con la media
 * de las medidas de cada una; null en las semanas sin medida.
 */
export function semanasCuerpo(medidas: readonly Composicion[], hoy: string, semanas = 12): SemanaCuerpo[] {
  const ultimoLunes = semanaDe(hoy)[0]!;
  const r: SemanaCuerpo[] = [];
  for (let i = semanas - 1; i >= 0; i--) {
    const lunes = sumarDias(ultimoLunes, -7 * i), domingo = sumarDias(lunes, 6);
    r.push({ lunes, medida: mediaCuerpo(medidas.filter((m) => m.dia >= lunes && m.dia <= domingo)) });
  }
  return r;
}

/** Ventana y mínimos para decir qué pasa con la grasa y la masa magra: tres medidas con grasa en seis semanas. */
export const TENDENCIA_CUERPO = { dias: 42, medidas: 3, diasEntrePrimeraYUltima: 14 } as const;

export interface TendenciaCuerpo { grasaKg: Variacion; magraKg: Variacion; dias: number; medidas: number }

/**
 * Cambio de la grasa y de la masa magra en kg en las últimas seis semanas, con la recta de mínimos cuadrados en vez de
 * la primera y la última medida, para que una pesada con más o menos agua pese menos. Lo pequeño sale estable
 * (`UMBRAL_ESTABLE`). Null con menos de tres medidas con grasa o con menos de dos semanas entre la primera y la última.
 */
export function tendenciaCuerpo(medidas: readonly Composicion[], hoy: string): TendenciaCuerpo | null {
  const desde = sumarDias(hoy, 1 - TENDENCIA_CUERPO.dias);
  const con = medidas.filter((m) => m.dia >= desde && m.dia <= hoy && m.grasaKg !== null && m.magraKg !== null)
    .sort((x, y) => x.dia.localeCompare(y.dia));
  if (con.length < TENDENCIA_CUERPO.medidas) return null;
  const dias = Math.round((Date.parse(`${con.at(-1)!.dia}T12:00:00Z`) - Date.parse(`${con[0]!.dia}T12:00:00Z`)) / 86_400_000);
  if (dias < TENDENCIA_CUERPO.diasEntrePrimeraYUltima) return null;
  const cambio = (campo: "grasaKg" | "magraKg"): Variacion => {
    const diferencia = (tendenciaPeso(con.map((m) => ({ dia: m.dia, kg: m[campo]! }))) ?? 0) * dias;
    return { diferencia, sentido: Math.abs(diferencia) < UMBRAL_ESTABLE[campo] - 1e-9 ? "estable" : diferencia > 0 ? "sube" : "baja" };
  };
  return { grasaKg: cambio("grasaKg"), magraKg: cambio("magraKg"), dias, medidas: con.length };
}

export type ClaveCuerpo = "weight_kg" | "body_fat_pct" | "body_water_pct" | "muscle_pct" | "bone_kg" | "bmr_kcal" | "amr_kcal";

export interface CampoCuerpo { clave: ClaveCuerpo; nombre: string; unidad: "kg" | "%" | "kcal"; min: number; max: number; decimales: 0 | 1 | 2 }

/**
 * Campos de una medida en el orden en que la báscula los enseña. Solo el peso es obligatorio. Los rangos son los
 * que una persona puede tener de verdad; nutrición acepta algo más (sus restricciones solo impiden lo imposible).
 */
export const CAMPOS_CUERPO: readonly CampoCuerpo[] = [
  { clave: "weight_kg", nombre: "Peso", unidad: "kg", min: 20, max: 400, decimales: 2 },
  { clave: "body_fat_pct", nombre: "Grasa", unidad: "%", min: 2, max: 75, decimales: 1 },
  { clave: "body_water_pct", nombre: "Agua", unidad: "%", min: 20, max: 85, decimales: 1 },
  { clave: "muscle_pct", nombre: "Músculo", unidad: "%", min: 10, max: 75, decimales: 1 },
  { clave: "bone_kg", nombre: "Hueso", unidad: "kg", min: 0.5, max: 10, decimales: 1 },
  { clave: "bmr_kcal", nombre: "BMR", unidad: "kcal", min: 500, max: 5000, decimales: 0 },
  { clave: "amr_kcal", nombre: "AMR", unidad: "kcal", min: 600, max: 10000, decimales: 0 },
];

/** Lo que Salud no puede traer y se añade a mano en «Completar». */
export const CLAVES_COMPLETAR = ["body_water_pct", "muscle_pct", "bone_kg", "bmr_kcal", "amr_kcal"] as const satisfies readonly ClaveCuerpo[];

/** ¿Tiene la medida alguna de las cifras que se añaden a mano? */
export const estaCompletada = (c: Composicion): boolean =>
  c.aguaPct !== null || c.musculoPct !== null || c.huesoKg !== null || c.bmr !== null || c.amr !== null;

/** Lo que se manda a nutrición: el peso y los seis campos, con null en los vacíos (lo que se ve es lo que se guarda). */
export type MedidaEscrita = { weight_kg: number } & { [K in Exclude<ClaveCuerpo, "weight_kg">]: number | null };

const textoANumero = (t: string) => {
  const limpio = t.trim().replace(",", ".");
  return /^\d+(\.\d*)?$|^\.\d+$/.test(limpio) ? Number(limpio) : NaN;
};
const conComa = (n: number) => String(n).replace(".", ",");

/**
 * Lee lo escrito en «Completar» o en el peso de Perfil (con coma o punto). Devuelve la medida con cada valor redondeado a sus decimales, o los
 * errores por campo: el peso es obligatorio y cada cifra debe caer en su rango.
 */
export function leerMedidaCuerpo(textos: Partial<Record<ClaveCuerpo, string>>):
  { medida: MedidaEscrita; errores: null } | { medida: null; errores: Partial<Record<ClaveCuerpo, string>> } {
  const errores: Partial<Record<ClaveCuerpo, string>> = {};
  const valores: Partial<Record<ClaveCuerpo, number | null>> = {};
  for (const c of CAMPOS_CUERPO) {
    const texto = textos[c.clave]?.trim() ?? "";
    if (!texto) {
      if (c.clave === "weight_kg") errores[c.clave] = "Escribe tu peso.";
      valores[c.clave] = null;
      continue;
    }
    const n = textoANumero(texto);
    const f = 10 ** c.decimales;
    const redondo = Math.round(n * f) / f;
    if (!Number.isFinite(n) || redondo < c.min || redondo > c.max) {
      errores[c.clave] = `Entre ${conComa(c.min)} y ${conComa(c.max)} ${c.unidad}.`;
      continue;
    }
    valores[c.clave] = redondo;
  }
  if (Object.keys(errores).length) return { medida: null, errores };
  return { medida: valores as MedidaEscrita, errores: null };
}
