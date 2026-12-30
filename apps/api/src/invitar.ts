/** Escribe un enlace para crear una cuenta o, con un email, para cambiar la contraseña de esa cuenta:
 *  docker compose exec api node invitar.mjs [email] */
import { crearInvitacion } from "./acceso";
import { leerConfig } from "./config";
import { conectar, migrar } from "./db";

const config = leerConfig(), sql = conectar(config.databaseUrl), email = process.argv[2]?.trim().toLowerCase() ?? null;
await migrar(sql);
if (email && !(await sql`select 1 from credenciales where email = ${email}`).length) { console.error(`No hay ninguna cuenta con ${email}`); process.exitCode = 1; }
else console.log(await crearInvitacion(sql, config.origen, email));
await sql.end();
