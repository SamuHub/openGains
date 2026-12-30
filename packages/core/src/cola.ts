/**
 * Cola de la comida sin conexión: lo que se guarda sin red espera en el móvil y se envía al volver.
 * Las comidas nuevas llevan el id creado en el móvil, así que reenviarlas no las duplica.
 */
import type { TipoComida } from "./ajustar";

/** Lo que el día necesita para pintar una comida pendiente sin preguntar al servidor. */
export interface ResumenPendiente {
  tipo: TipoComida;
  /** Momento con su zona («2026-12-11T14:10:00+01:00»). */
  momento: string;
  kcal: number;
  proteina: number;
  hidratos: number;
  grasa: number;
  nombres: string[];
}

export interface Operacion {
  /** Comida afectada (en las nuevas, el id creado en el móvil). */
  comida: string;
  tipo: "crear" | "editar" | "eliminar";
  /** Día local de la comida (y, si se movió, el día en el que estaba). */
  dia: string;
  diaAnterior?: string;
  cuerpo?: unknown;
  resumen?: ResumenPendiente;
  /** Fallo definitivo del servidor: ya no se reintenta y se puede descartar. */
  error?: string;
}

/**
 * Añade una operación a la cola juntándola con la que ya hubiera de esa comida: una nueva que se edita sigue siendo
 * nueva (con el cuerpo nuevo), una nueva que se elimina desaparece sin llegar al servidor y lo último manda.
 */
export function encolar(cola: Operacion[], op: Operacion): Operacion[] {
  const previa = cola.find((o) => o.comida === op.comida);
  const resto = cola.filter((o) => o.comida !== op.comida);
  if (!previa || previa.error) return [...resto, op];
  if (previa.tipo === "crear") {
    if (op.tipo === "eliminar") return resto;
    return [...resto, { ...op, tipo: "crear", diaAnterior: undefined }];
  }
  return [...resto, { ...op, diaAnterior: previa.diaAnterior ?? previa.dia }];
}

export interface ComidaDia {
  id: string;
  meal_type: TipoComida;
  logged_at: string;
  calories: string | number;
  protein: string | number;
  carbohydrates: string | number;
  fat: string | number;
  food_names?: string[] | null;
  pendiente?: "guardar" | "error";
}

export interface TotalesDia { calories: number; protein: number; carbohydrates: number; fat: number }

const deResumen = (comida: string, r: ResumenPendiente, op: Operacion): ComidaDia => ({
  id: comida, meal_type: r.tipo, logged_at: r.momento, calories: r.kcal, protein: r.proteina, carbohydrates: r.hidratos, fat: r.grasa,
  food_names: r.nombres, pendiente: op.error ? "error" : "guardar",
});

/** Las comidas de un día con lo pendiente aplicado (nuevas y editadas marcadas, eliminadas fuera) y sus totales. */
export function aplicarPendientes(dia: string, comidas: ComidaDia[], cola: Operacion[]): { comidas: ComidaDia[]; totales: TotalesDia } {
  let lista = [...comidas];
  for (const op of cola) {
    const sale = lista.some((c) => c.id === op.comida) && (op.tipo === "eliminar" || op.dia !== dia);
    if (sale && !op.error) lista = lista.filter((c) => c.id !== op.comida);
    if (op.tipo === "eliminar" || op.dia !== dia || !op.resumen) continue;
    const pendiente = deResumen(op.comida, op.resumen, op);
    lista = lista.some((c) => c.id === op.comida) ? lista.map((c) => (c.id === op.comida ? pendiente : c)) : [...lista, pendiente];
  }
  lista.sort((a, b) => Date.parse(a.logged_at) - Date.parse(b.logged_at));
  const suma = (k: keyof TotalesDia) => lista.reduce((t, c) => t + Number(c[k]), 0);
  return { comidas: lista, totales: { calories: suma("calories"), protein: suma("protein"), carbohydrates: suma("carbohydrates"), fat: suma("fat") } };
}

/** Medida guardada sin conexión: el cuerpo entero de `PUT /weight`, uno por día. */
export interface PesadaPendiente { measured_on: string; [campo: string]: unknown }

/** Añade una pesada a la cola: la del mismo día la sustituye (`PUT /weight` guarda una medida por día). */
export function encolarPesada(cola: readonly PesadaPendiente[], pesada: PesadaPendiente): PesadaPendiente[] {
  return [...cola.filter((p) => p.measured_on !== pesada.measured_on), pesada];
}
