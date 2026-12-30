import type { RegistroSync } from "@opengains/core";
import type postgres from "postgres";

export const nombreValido = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0 && x.trim().length <= 60;

/** Escribe registros en la partición de un perfil: gana el `actualizado` mayor y cada cambio recibe un `seq` nuevo. */
export async function guardar(tx: postgres.TransactionSql, perfilId: string, registros: RegistroSync[]) {
  // Un perfil escribe de uno en uno: así `seq` crece en el mismo orden en que se confirman sus cambios.
  await tx`select pg_advisory_xact_lock(hashtext(${perfilId}))`;
  let aplicados = 0;
  for (const r of registros) {
    const res = await tx`
      insert into registros (perfil_id, tabla, id, actualizado, borrado, datos, tamano)
      values (${perfilId}, ${r.tabla}, ${r.id}, ${r.actualizado}, ${r.datos.borrado === 1}, ${tx.json(r.datos as never)}, ${JSON.stringify(r.datos).length})
      on conflict (perfil_id, tabla, id) do update
        set actualizado = excluded.actualizado, borrado = excluded.borrado, datos = excluded.datos, tamano = excluded.tamano,
            seq = nextval('registros_seq')
        where excluded.actualizado > registros.actualizado`;
    aplicados += res.count;
    if (r.tabla === "perfiles" && typeof r.datos.nombre === "string" && nombreValido(r.datos.nombre)) {
      await tx`update cuentas set nombre = ${r.datos.nombre.trim()} where perfil_id = ${perfilId}`;
    }
  }
  return aplicados;
}
