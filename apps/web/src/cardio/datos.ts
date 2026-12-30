import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/db";

export function useActividades(perfilId: string) {
  return useLiveQuery(() => db.actividades.where("[perfilId+inicio]")
    .between([perfilId, -Infinity], [perfilId, Infinity]).reverse().filter((a) => !a.borrado).toArray(), [perfilId]);
}

export async function actividadesEntre(perfilId: string, desde: number, hasta: number) {
  return db.actividades.where("[perfilId+inicio]").between([perfilId, desde], [perfilId, hasta], true, false).filter((a) => !a.borrado).toArray();
}

/** Deportes a mano desde `desde` (ms) hasta ahora, para el mapa muscular y los músculos olvidados del gym. */
export function useDeportesDesde(perfilId: string, desde: number) {
  return useLiveQuery(async () => (await actividadesEntre(perfilId, desde, Infinity)).filter((a) => a.fuente === "manual"), [perfilId, desde]);
}
