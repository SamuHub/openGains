import { conPesoDeNutricion, fechaLocal, ultimoPeso } from "@opengains/core";
import { notifyManager } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { type Ajustes, db } from "../db/db";
import { claveNutricion, clienteConsultas } from "../servicios/consultas";
import { nutricion, pedir } from "../servicios/nutricion";
import type { components } from "../servicios/nutricion.gen";

/**
 * Un solo peso: el de nutrición, que es de la cuenta dueña del móvil. El gym lo lee de la
 * caché del móvil, sin pedirlo al servicio cada vez; Perfil, Progreso e Inicio lo mantienen al día. Las demás
 * personas del móvil («Cambiar de persona») no tienen cuenta de nutrición aquí y conservan su peso en los ajustes.
 */
type Medida = components["schemas"]["WeightResponse"];

/** Perfil de la cuenta dueña del móvil (undefined mientras carga; null si no hay). */
export const useDuenoDelMovil = () =>
  useLiveQuery(async () => ((await db.meta.get("perfilDelMovil"))?.valor as string | undefined) ?? null, []);

const esListaDePesos = (k: readonly unknown[]) => k[0] === "nutricion" && k[1] === "weight" && k.length === 3 && typeof k[2] === "object";

/** Último peso de nutrición que haya en la caché (de cualquier consulta de la lista de pesos). */
function pesoEnCache(): number | null {
  const listas = clienteConsultas.getQueriesData<Medida[]>({ predicate: (q) => esListaDePesos(q.queryKey) });
  return ultimoPeso(listas.flatMap(([, d]) => d ?? []))?.kg ?? null;
}

// La caché avisa en el acto, también cuando otro componente crea una consulta mientras se pinta: el aviso se deja para
// después para no actualizar App en mitad del render de otro componente.
const suscribirCache = (f: () => void) => clienteConsultas.getQueryCache().subscribe(() => notifyManager.schedule(f));

export function usePesoEnCache(): number | null {
  return useSyncExternalStore(suscribirCache, pesoEnCache);
}

/** Los ajustes de una persona con el peso único si es la dueña del móvil. */
export function useConPeso(): (perfilId: string, a: Ajustes) => Ajustes {
  const dueno = useDuenoDelMovil();
  const peso = usePesoEnCache();
  return useMemo(() => (perfilId: string, a: Ajustes) => conPesoDeNutricion(a, !!dueno && perfilId === dueno, peso), [dueno, peso]);
}

/** Los ajustes de la persona activa tal como los usa la app (con el peso único). */
export function useAjustesConPeso(perfilId: string | null, ajustes: Ajustes | null): Ajustes | null {
  const conPeso = useConPeso();
  return useMemo(() => (perfilId && ajustes ? conPeso(perfilId, ajustes) : ajustes), [conPeso, perfilId, ajustes]);
}

/**
 * Una vez por dueño: si tenía un peso en los ajustes del gym y nutrición no tiene ninguno, se anota hoy; después el
 * de los ajustes se borra (y se sincroniza). Sin servicio de nutrición no se toca nada.
 */
export function useMigrarPeso(perfilId: string | null, ajustes: Ajustes | null) {
  const dueno = useDuenoDelMovil();
  const pesoLocal = ajustes?.pesoCorporal ?? null;
  const pendiente = !!dueno && dueno === perfilId && pesoLocal !== null;
  useEffect(() => {
    if (!pendiente || !perfilId) return;
    let vivo = true;
    (async () => {
      const yo = await pedir(nutricion.GET("/users/me"));
      const clave = claveNutricion("/weight", { query: { user_id: yo.id } });
      let medidas = await pedir(nutricion.GET("/weight", { params: { query: { user_id: yo.id } } }));
      if (!vivo) return;
      if (medidas.length === 0) {
        const nueva = await pedir(nutricion.PUT("/weight", { body: { user_id: yo.id, measured_on: fechaLocal(), weight_kg: pesoLocal! } }));
        medidas = [nueva];
      }
      // Una lectura en vuelo (Inicio, Perfil) pedida antes de anotarlo volvería sin él y lo pisaría.
      await clienteConsultas.cancelQueries({ queryKey: clave });
      clienteConsultas.setQueryData(clave, medidas);
      const actual = await db.ajustes.get(perfilId);
      if (actual && actual.pesoCorporal !== null) await db.ajustes.put({ ...actual, pesoCorporal: null, actualizado: Date.now() });
    })().catch(() => { /* sin servicio de nutrición: se intentará otro día */ });
    return () => { vivo = false; };
  }, [pendiente, perfilId, pesoLocal]);
}
