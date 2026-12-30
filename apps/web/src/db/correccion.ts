import { corregirEnRutina, corregirKg, type CorreccionPeso, type Ejercicio, type RutinaEjercicio } from "@opengains/core";
import { db } from "./db";
import { rutinasCon } from "./traspaso";

const ahora = () => Date.now();

/** Rutinas de la persona con un peso puesto en ese ejercicio. */
export async function rutinasConPeso(perfilId: string, ejercicioId: string) {
  return (await rutinasCon(perfilId, ejercicioId)).filter((r) => r.ejercicios.some((e) => e.ejercicioId === ejercicioId && e.kg !== null));
}

/**
 * Corrige los kilos de las series hechas de un ejercicio en los entrenos indicados y, si se pide, el peso puesto en
 * las rutinas. Solo toca lo de esa persona. Devuelve cómo deshacerlo, sin pisar lo que se haya cambiado después.
 */
export async function corregirPesos(perfilId: string, e: Pick<Ejercicio, "id" | "registro">, sesionIds: readonly string[], c: CorreccionPeso, enRutinas: boolean): Promise<() => Promise<void>> {
  const series: { id: string; antes: number | null; despues: number | null }[] = [];
  const rutinas: { id: string; antes: RutinaEjercicio[]; despues: RutinaEjercicio[] }[] = [];
  await db.transaction("rw", [db.bloques, db.series, db.rutinas, db.carpetas], async () => {
    const t = ahora();
    const bloques = (await db.bloques.where("[perfilId+ejercicioId+fecha]").between([perfilId, e.id, 0], [perfilId, e.id, 8.64e15]).toArray())
      .filter((b) => !b.borrado && sesionIds.includes(b.sesionId)).map((b) => b.id);
    for (const s of await db.series.where("bloqueId").anyOf(bloques).toArray()) {
      const kg = corregirKg(s.kg, c, e.registro);
      if (s.borrado || s.hecha !== 1 || kg === s.kg) continue;
      series.push({ id: s.id, antes: s.kg, despues: kg });
      await db.series.update(s.id, { kg, actualizado: t });
    }
    if (enRutinas) for (const r of await rutinasConPeso(perfilId, e.id)) {
      const despues = corregirEnRutina(r.ejercicios, e.id, c, e.registro);
      rutinas.push({ id: r.id, antes: r.ejercicios, despues });
      await db.rutinas.update(r.id, { ejercicios: despues, actualizado: t });
    }
  });
  return () => db.transaction("rw", db.series, db.rutinas, async () => {
    const t = ahora();
    for (const s of series) if ((await db.series.get(s.id))?.kg === s.despues) await db.series.update(s.id, { kg: s.antes, actualizado: t });
    for (const r of rutinas) {
      if (JSON.stringify((await db.rutinas.get(r.id))?.ejercicios) === JSON.stringify(r.despues)) await db.rutinas.update(r.id, { ejercicios: r.antes, actualizado: t });
    }
  });
}
