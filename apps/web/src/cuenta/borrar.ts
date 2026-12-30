import { db } from "../db/db";

/** Quita de este móvil todo lo de la cuenta: registros, fotos, cola de comida y consultas guardadas. El tema se queda. */
export async function borrarDelMovil() {
  await db.delete();
  for (const clave of Object.keys(localStorage)) if (clave !== "opengains-tema") localStorage.removeItem(clave);
}
