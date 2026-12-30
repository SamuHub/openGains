/**
 * Reutilizar comidas y alimentos propios (PRODUCT_SPEC §18 y §20): lo que no depende de la pantalla.
 */
import type { ItemBorrador } from "./ajustar";
import { codigoValido, limpiarCodigo } from "./codigo";
import { parsear } from "./formato";

/** Un alimento de una comida reutilizable tal como lo da el servicio (valores actuales del catálogo). */
export interface ItemReutilizable {
  food_catalog_item_id?: string | null;
  user_food_id?: string | null;
  food_name: string;
  brand?: string | null;
  image_url?: string | null;
  grams: string | number;
  calories_per_100g?: string | number | null;
  protein_per_100g?: string | number | null;
  carbohydrates_per_100g?: string | number | null;
  fat_per_100g?: string | number | null;
  unavailable?: boolean;
}

const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));

/**
 * Renglones para el borrador con las cantidades guardadas y la nutrición actual. Un alimento que ya no está disponible
 * entra sin valores: cuenta como pendiente y no deja guardar hasta quitarlo o cambiarlo.
 */
export function itemsDeReutilizable(items: ItemReutilizable[], clave: () => string): ItemBorrador[] {
  return items.map((i) => {
    const id = i.food_catalog_item_id ?? i.user_food_id ?? "";
    const k = num(i.calories_per_100g), p = num(i.protein_per_100g), c = num(i.carbohydrates_per_100g), g = num(i.fat_per_100g);
    const disponible = !i.unavailable && k !== null && p !== null && c !== null && g !== null;
    return {
      clave: clave(),
      alimento: { id, tipo: i.food_catalog_item_id ? "catalogue" : "user_food", nombre: i.food_name, detalle: i.brand ?? null, imagen: i.image_url ?? null },
      gramos: Number(i.grams),
      ...(disponible ? { por100: { kcal: k!, proteina: p!, hidratos: c!, grasa: g! } } : {}),
    };
  });
}

/** Nombre que se propone al guardar una favorita: los dos primeros alimentos («Avena y yogur», «Arroz, pollo y 2 más»). */
export function nombrePropuesto(nombres: string[]): string {
  const n = nombres.map((x) => x.trim()).filter(Boolean);
  if (n.length === 0) return "Mi comida";
  const base = n.length === 1 ? n[0]! : n.length === 2 ? `${n[0]} y ${minuscula(n[1]!)}` : `${n[0]}, ${minuscula(n[1]!)} y ${n.length - 2} más`;
  return base.length <= 60 ? base : `${base.slice(0, 59).trimEnd()}…`;
}
const minuscula = (s: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** Valores por 100 g a partir de los de una ración de `gramos` (las etiquetas suelen darlos por ración). */
export function por100DeRacion<T extends Record<string, number | null>>(valores: T, gramos: number): T {
  if (!(gramos > 0)) throw new Error("La ración necesita gramos");
  const f = 100 / gramos;
  return Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, v === null ? null : Math.round(v * f * 100) / 100])) as T;
}

/** Formulario de un alimento propio tal como se escribe (números con coma o punto). */
export interface FormularioPropio {
  nombre: string;
  marca: string;
  codigo: string;
  base: "100" | "racion";
  racion: string;
  kcal: string;
  proteina: string;
  hidratos: string;
  grasa: string;
  fibra: string;
  azucares: string;
}

export interface ValoresPropio {
  display_name: string;
  brand: string | null;
  barcode: string | null;
  calories_per_100g: number;
  protein_per_100g: number;
  carbohydrates_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g: number | null;
  sugars_per_100g: number | null;
}

const OBLIGATORIOS = [["kcal", "las calorías"], ["proteina", "la proteína"], ["hidratos", "los carbohidratos"], ["grasa", "la grasa"]] as const;

/** Valida el formulario y lo pasa a valores por 100 g para el servicio. */
export function valoresPropio(f: FormularioPropio): { ok: true; valores: ValoresPropio } | { ok: false; error: string } {
  const leer = (t: string) => { const x = parsear(t); return x === null ? null : x; };
  if (!f.nombre.trim()) return { ok: false, error: "Escribe el nombre." };
  const codigo = limpiarCodigo(f.codigo);
  if (codigo && !codigoValido(codigo)) return { ok: false, error: "El código de barras no es válido." };
  for (const [k, nombre] of OBLIGATORIOS) {
    const v = leer(f[k]);
    if (v === null) return { ok: false, error: `Falta ${nombre}.` };
    if (v < 0) return { ok: false, error: "Los valores no pueden ser negativos." };
  }
  const fibra = leer(f.fibra), azucares = leer(f.azucares);
  if ((fibra ?? 0) < 0 || (azucares ?? 0) < 0) return { ok: false, error: "Los valores no pueden ser negativos." };
  const base = { kcal: leer(f.kcal)!, proteina: leer(f.proteina)!, hidratos: leer(f.hidratos)!, grasa: leer(f.grasa)!, fibra, azucares };
  let v = base;
  if (f.base === "racion") {
    const g = leer(f.racion);
    if (g === null || g <= 0) return { ok: false, error: "Indica los gramos de la ración." };
    v = por100DeRacion(base, g);
  }
  if (v.proteina + v.hidratos + v.grasa > 100.5) return { ok: false, error: "Proteína, carbohidratos y grasa suman más de 100 g por cada 100 g." };
  if (v.kcal > 900) return { ok: false, error: "Son más de 900 kcal por 100 g: revisa las calorías o la ración." };
  return {
    ok: true,
    valores: {
      display_name: f.nombre.trim(), brand: f.marca.trim() || null, barcode: codigo || null,
      calories_per_100g: v.kcal, protein_per_100g: v.proteina, carbohydrates_per_100g: v.hidratos, fat_per_100g: v.grasa,
      fiber_per_100g: v.fibra, sugars_per_100g: v.azucares,
    },
  };
}
