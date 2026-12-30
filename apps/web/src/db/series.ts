import { type Serie, type TipoSerie, uuidv7 } from "@opengains/core";

export function nuevaSerie(sesionId: string, bloqueId: string, orden: number, tipo: TipoSerie = "normal", lado: Serie["lado"] = null): Serie {
  return { id: uuidv7(), sesionId, bloqueId, orden, tipo, kg: null, reps: null, segundos: null, metros: null,
    hecha: 0, hechaEn: null, actualizado: Date.now(), ...(lado ? { lado } : {}) };
}

/** Series vacías para un bloque: una o una pareja izquierda/derecha por cada serie. */
export function seriesVacias(sesionId: string, bloqueId: string, tipos: TipoSerie[], porLados: boolean): Serie[] {
  const out: Serie[] = [];
  for (const t of tipos) {
    if (porLados) { out.push(nuevaSerie(sesionId, bloqueId, out.length, t, "izq")); out.push(nuevaSerie(sesionId, bloqueId, out.length, t, "der")); }
    else out.push(nuevaSerie(sesionId, bloqueId, out.length, t));
  }
  return out;
}
