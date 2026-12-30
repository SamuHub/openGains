/**
 * Ajustar comida: el borrador de una comida nueva o editada, sus totales y
 * lo que se manda al servicio. Nunca se inventa una cantidad: un alimento sin gramos queda pendiente y no deja guardar.
 * Las entradas ya guardadas conservan su instantánea nutricional (se escala con los gramos); solo los alimentos nuevos
 * usan los valores actuales del catálogo.
 */

export type TipoComida = "breakfast" | "lunch" | "snack" | "dinner";
export const TIPOS_COMIDA: readonly (readonly [TipoComida, string])[] = [
  ["breakfast", "Desayuno"], ["lunch", "Comida"], ["snack", "Merienda"], ["dinner", "Cena"],
];

export interface Nutrientes { kcal: number; proteina: number; hidratos: number; grasa: number }

export interface ItemBorrador {
  /** Identificador local del renglón (dos veces el mismo alimento son dos renglones). */
  clave: string;
  /** Entrada guardada que edita, si la hay. */
  entrada?: string;
  alimento: { id: string; tipo: "catalogue" | "user_food"; nombre: string; detalle?: string | null; imagen?: string | null };
  /** Gramos elegidos; null = pendiente. */
  gramos: number | null;
  /** Instantánea de una entrada guardada: sus nutrientes para `gramosBase` gramos. */
  instantanea?: { gramosBase: number; valores: Nutrientes };
  /** Valores por 100 g de un alimento nuevo. */
  por100?: Nutrientes;
}

export interface Borrador {
  /** Comida guardada que se edita; null si es nueva. */
  comida: string | null;
  tipo: TipoComida;
  /** Día local (AAAA-MM-DD) y hora (HH:MM). */
  dia: string;
  hora: string;
  items: ItemBorrador[];
  /** Favorita de la que sale, para contar su uso al guardar. */
  favorita?: string;
}

const CERO: Nutrientes = { kcal: 0, proteina: 0, hidratos: 0, grasa: 0 };
const escalar = (v: Nutrientes, f: number): Nutrientes => ({ kcal: v.kcal * f, proteina: v.proteina * f, hidratos: v.hidratos * f, grasa: v.grasa * f });
const sumar = (a: Nutrientes, b: Nutrientes): Nutrientes => ({ kcal: a.kcal + b.kcal, proteina: a.proteina + b.proteina, hidratos: a.hidratos + b.hidratos, grasa: a.grasa + b.grasa });

/** Nutrientes de un renglón, o null si falta la cantidad. */
export function nutrientesItem(i: ItemBorrador): Nutrientes | null {
  if (i.gramos === null || !(i.gramos > 0)) return null;
  if (i.instantanea && i.instantanea.gramosBase > 0) return escalar(i.instantanea.valores, i.gramos / i.instantanea.gramosBase);
  if (i.por100) return escalar(i.por100, i.gramos / 100);
  return null;
}

/** Totales del borrador y cuántos renglones están pendientes de cantidad. */
export function totalesBorrador(items: ItemBorrador[]): Nutrientes & { pendientes: number } {
  let total = CERO, pendientes = 0;
  for (const i of items) {
    const n = nutrientesItem(i);
    if (n) total = sumar(total, n);
    else pendientes++;
  }
  return { ...total, pendientes };
}

/** Tipo de comida que se propone según la hora local («HH:MM»). */
export function tipoPorHora(hora: string): TipoComida {
  const [h, m] = hora.split(":").map(Number);
  const min = h! * 60 + (m ?? 0);
  if (min >= 5 * 60 && min < 12 * 60) return "breakfast";
  if (min >= 12 * 60 && min < 16 * 60 + 30) return "lunch";
  if (min >= 16 * 60 + 30 && min < 20 * 60) return "snack";
  return "dinner";
}

/** Primer motivo por el que no se puede guardar, o null. */
export function errorBorrador(b: Borrador): string | null {
  if (b.items.length === 0) return "Añade al menos un alimento.";
  const p = b.items.filter((i) => nutrientesItem(i) === null).length;
  if (p) return p === 1 ? "Falta la cantidad de un alimento." : `Falta la cantidad de ${p} alimentos.`;
  if (!/^\d{2}:\d{2}$/.test(b.hora)) return "Revisa la hora.";
  return null;
}

/** ¿Difiere el borrador de la comida guardada (o, si es nueva, tiene algo)? */
export function borradorCambiado(b: Borrador, guardada: Borrador | null): boolean {
  if (!guardada) return b.items.length > 0;
  const firma = (x: Borrador) => JSON.stringify([x.tipo, x.dia, x.hora, x.items.map((i) => [i.entrada ?? null, i.alimento.id, i.gramos])]);
  return firma(b) !== firma(guardada);
}

/**
 * Momento con la zona del móvil: «2026-12-11T14:10:00+01:00». El desfase es el de ese día y hora, así que respeta
 * los cambios de hora.
 */
export function momentoLocal(dia: string, hora: string): string {
  const [a, mes, d] = dia.split("-").map(Number);
  const [h, m] = hora.split(":").map(Number);
  const off = -new Date(a!, mes! - 1, d!, h!, m!).getTimezoneOffset();
  const s = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  return `${dia}T${hora}:00${s}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** Renglones para el servicio (cantidad en gramos). Lanza si falta alguna cantidad: comprueba antes errorBorrador. */
export function itemsPeticion(items: ItemBorrador[]) {
  return items.map((i) => {
    if (i.gramos === null || !(i.gramos > 0)) throw new Error("Falta una cantidad");
    const g = Math.round(i.gramos * 10) / 10;
    return {
      entry_id: i.entrada ?? null,
      food_catalog_item_id: i.alimento.tipo === "catalogue" ? i.alimento.id : null,
      user_food_id: i.alimento.tipo === "user_food" ? i.alimento.id : null,
      grams: g, quantity: g, unit: "g",
    };
  });
}

/** Lo mínimo de un resultado de búsqueda del servicio para llevarlo al borrador (decimales como texto o número). */
export interface AlimentoBuscado {
  id: string;
  kind: "catalogue" | "user_food";
  display_name: string;
  brand?: string | null;
  variant_description?: string | null;
  image_url?: string | null;
  calories_per_100g: string | number;
  protein_per_100g: string | number;
  carbohydrates_per_100g: string | number;
  fat_per_100g: string | number;
}

/** Segunda línea de un alimento: marca y variante, si las hay. */
export const detalleAlimento = (a: Pick<AlimentoBuscado, "brand" | "variant_description">) =>
  [a.brand, a.variant_description].filter((x) => x && x.trim()).join(" · ") || null;

/** Renglón nuevo para el borrador, sin cantidad: la indica la persona en Ajustar comida. */
export function itemDeAlimento(a: AlimentoBuscado, clave: string): ItemBorrador {
  return {
    clave,
    alimento: { id: a.id, tipo: a.kind, nombre: a.display_name, detalle: detalleAlimento(a), imagen: a.image_url ?? null },
    gramos: null,
    por100: { kcal: Number(a.calories_per_100g), proteina: Number(a.protein_per_100g), hidratos: Number(a.carbohydrates_per_100g), grasa: Number(a.fat_per_100g) },
  };
}
