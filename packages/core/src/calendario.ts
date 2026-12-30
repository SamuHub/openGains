import { fechaLocal } from "./plan";
import { estadoDia, type EstadoDia } from "./progreso";

/** Agrupa sesiones o actividades por su fecha local, en el orden de entrada. */
export function agruparPorDia<T extends { inicio: number }>(registros: readonly T[]): Map<string, T[]> {
  const porDia = new Map<string, T[]>();
  for (const registro of registros) {
    const dia = fechaLocal(new Date(registro.inicio));
    const grupo = porDia.get(dia);
    if (grupo) grupo.push(registro);
    else porDia.set(dia, [registro]);
  }
  return porDia;
}

interface RegistroComida {
  day: string;
  calories: string | number;
  calorie_goal?: string | number | null;
}

export interface ComidaCalendario { kcal: number; estado: EstadoDia }

export function comidaPorDia(registros: readonly RegistroComida[], tolerancia: number) {
  const porDia = new Map<string, ComidaCalendario>();
  for (const registro of registros) {
    const kcal = Number(registro.calories);
    const objetivo = registro.calorie_goal == null ? null : Number(registro.calorie_goal);
    porDia.set(registro.day, { kcal, estado: estadoDia(kcal, objetivo, tolerancia) });
  }
  return porDia;
}
