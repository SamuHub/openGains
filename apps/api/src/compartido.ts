// Lo que ve de ti quien te apunta un entreno en pareja: tu peso, tu sexo y tus series, para tu liga y tus récords.
import type { HistorialCompartido, Serie, Sexo } from "@opengains/core";
import type { Hono } from "hono";
import type { Entorno } from "./auth";
import type { Sql } from "./db";

type FilaBloque = { sesionId: string; ejercicioId: string; fecha: number; series: Serie[] };
const sexoValido = (x: string | null | undefined): Sexo | null => (x === "male" || x === "female" ? x : null);

/** El último peso y el sexo del plan de comida, que está en la misma base. Sin cuenta en nutrición, nada. */
async function deNutricion(sql: Sql, perfilId: string): Promise<{ kg: number | null; sexo: string | null }> {
  const [{ hay }] = await sql<[{ hay: boolean }]>`select to_regclass('nutricion.weight_entries') is not null as hay`;
  if (!hay) return { kg: null, sexo: null };
  const [u] = await sql<{ kg: number | null; sexo: string | null }[]>`
    select u.nutrition_profile->>'equation' as sexo,
      (select w.weight_kg::float8 from nutricion.weight_entries w where w.user_id = u.id order by w.measured_on desc limit 1) as kg
    from nutricion.users u join cuentas c on lower(u.email) = lower(c.email) where c.perfil_id = ${perfilId}`;
  return u ?? { kg: null, sexo: null };
}

export function rutasCompartido(app: Hono<Entorno>, sql: Sql, conPerfil: (email: string) => Promise<string | null>) {
  /** Solo entre dos cuentas con algún entreno en pareja aceptado, lo apuntara quien lo apuntara. Si no, null. */
  app.get("/api/pareja/:perfilId", async (c) => {
    const yo = await conPerfil(c.get("email"));
    if (!yo) return c.json({ error: "sin_perfil" }, 403);
    const otra = c.req.param("perfilId");
    const juntos = await sql`select 1 from entregas where estado = 'aceptada'
      and ((de = ${yo} and para = ${otra}) or (de = ${otra} and para = ${yo})) limit 1`;
    if (!juntos.length) return c.json(null);

    const [ajustes] = await sql<{ peso: number | null; pct: number | null; sexo: string | null; cuerpo: string | null }[]>`
      select (datos->>'pesoCorporal')::float8 as peso, (datos->>'pctPesoCorporal')::float8 as pct, datos->>'sexo' as sexo, datos->>'cuerpo' as cuerpo
      from registros where perfil_id = ${otra} and tabla = 'ajustes' and not borrado limit 1`;
    const nutricion = await deNutricion(sql, otra);
    const sesiones = await sql<{ id: string }[]>`select id from registros where perfil_id = ${otra} and tabla = 'sesiones'`;
    // Sin notas, valoraciones ni nombres: solo lo que hace falta para comparar series.
    const bloques = await sql<FilaBloque[]>`
      select s.id as "sesionId", b.datos->>'ejercicioId' as "ejercicioId", (s.datos->>'inicio')::float8 as fecha,
        jsonb_agg(x.datos - 'nota' order by (x.datos->>'orden')::float8) as series
      from registros s
      join registros b on b.perfil_id = s.perfil_id and b.tabla = 'bloques' and not b.borrado and b.datos->>'sesionId' = s.id
      join registros x on x.perfil_id = s.perfil_id and x.tabla = 'series' and not x.borrado and x.datos->>'bloqueId' = b.id and x.datos->>'hecha' = '1'
      where s.perfil_id = ${otra} and s.tabla = 'sesiones' and not s.borrado and s.datos->>'estado' = 'terminada'
      group by s.id, b.id, b.datos, s.datos order by fecha, (b.datos->>'orden')::float8`;
    return c.json({
      pesoCorporal: nutricion.kg ?? ajustes?.peso ?? null,
      pctPesoCorporal: ajustes?.pct ?? null,
      sexo: sexoValido(ajustes?.sexo) ?? sexoValido(nutricion.sexo) ?? sexoValido(ajustes?.cuerpo),
      sesiones: sesiones.map((s) => s.id),
      bloques: bloques.map((b) => ({ ...b })),
    } satisfies HistorialCompartido);
  });
}
