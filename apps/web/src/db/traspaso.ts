import { type Bloque, cambiarEnRutina, type RutinaEjercicio, uuidv7 } from "@opengains/core";
import { db } from "./db";
import { rutinasDe } from "./rutinas";

const ahora = () => Date.now();

/** Rutinas de la persona que llevan ese ejercicio. */
export async function rutinasCon(perfilId: string, ejercicioId: string) {
  return (await rutinasDe(perfilId)).rutinas.filter((r) => r.ejercicios.some((e) => e.ejercicioId === ejercicioId));
}

/**
 * Pasa a otro ejercicio las series de los entrenos indicados y, si se pide, lo cambia también en las rutinas.
 * Solo toca lo de esa persona: en un entreno en pareja, su bloque deja de compartir tarjeta con el de la otra, que
 * sigue con el ejercicio de antes. Devuelve cómo deshacerlo.
 */
export async function pasarSeries(perfilId: string, de: string, a: string, sesionIds: readonly string[], enRutinas: boolean): Promise<() => Promise<void>> {
  const bloques: Pick<Bloque, "id" | "tarjeta">[] = [];
  const rutinas: { id: string; ejercicios: RutinaEjercicio[] }[] = [];
  await db.transaction("rw", db.bloques, db.rutinas, db.carpetas, async () => {
    const t = ahora();
    const suyos = await db.bloques.where("[perfilId+ejercicioId+fecha]").between([perfilId, de, 0], [perfilId, de, 8.64e15]).toArray();
    for (const b of suyos) {
      if (b.borrado || !sesionIds.includes(b.sesionId)) continue;
      bloques.push({ id: b.id, tarjeta: b.tarjeta });
      await db.bloques.update(b.id, { ejercicioId: a, actualizado: t, ...(b.tarjeta ? { tarjeta: uuidv7() } : {}) });
    }
    if (enRutinas) for (const r of await rutinasCon(perfilId, de)) {
      rutinas.push({ id: r.id, ejercicios: r.ejercicios });
      await db.rutinas.update(r.id, { ejercicios: cambiarEnRutina(r.ejercicios, de, a), actualizado: t });
    }
  });
  return () => db.transaction("rw", db.bloques, db.rutinas, async () => {
    const t = ahora();
    for (const b of bloques) await db.bloques.update(b.id, { ejercicioId: de, actualizado: t, ...(b.tarjeta ? { tarjeta: b.tarjeta } : {}) });
    for (const r of rutinas) await db.rutinas.update(r.id, { ejercicios: r.ejercicios, actualizado: t });
  });
}
