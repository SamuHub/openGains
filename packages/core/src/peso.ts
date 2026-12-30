/** Un solo peso: el dueño es el servicio de nutrición; el gym usa el último. */
export interface MedidaPeso { measured_on: string; weight_kg: string | number }

/** La medida más reciente (por día) o null si no hay ninguna válida. */
export function ultimoPeso(medidas: readonly MedidaPeso[] | null | undefined): { kg: number; dia: string } | null {
  let mejor: { kg: number; dia: string } | null = null;
  for (const m of medidas ?? []) {
    const kg = Number(m.weight_kg);
    if (!(kg > 0) || (mejor && m.measured_on <= mejor.dia)) continue;
    mejor = { kg, dia: m.measured_on };
  }
  return mejor;
}

/** Los ajustes del gym con el peso de nutrición si la persona es la dueña del móvil (las demás conservan el suyo). */
export function conPesoDeNutricion<T extends { pesoCorporal: number | null }>(ajustes: T, esDueno: boolean, peso: number | null): T {
  return esDueno && peso !== null ? { ...ajustes, pesoCorporal: peso } : ajustes;
}
