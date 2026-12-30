import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router";
import { db } from "../db/db";
import { useEstado } from "../estado";

/** Último nombre leído de cada perfil: cada pantalla monta su propia inicial y, sin él, saldría vacía un fotograma. */
const ultimo = new Map<string, string>();

/** Inicial del perfil, arriba a la derecha de cada sección: abre el perfil. */
export function Inicial() {
  const { perfilId } = useEstado();
  const nombre = useLiveQuery(async () => {
    const n = (await db.perfiles.get(perfilId))?.nombre ?? "";
    ultimo.set(perfilId, n);
    return n;
  }, [perfilId], ultimo.get(perfilId));
  const letra = nombre?.trim().charAt(0).toLocaleUpperCase("es-ES") ?? "";
  return (
    <Link to="/perfil" className="inicial" aria-label={nombre ? `Perfil de ${nombre}` : "Perfil"}>
      <span aria-hidden="true">{letra}</span>
    </Link>
  );
}
