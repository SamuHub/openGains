import {
  BYTES_LOTE, type Cuenta, esDelPerfil, type EntregaPendiente, LOTE_BAJADA, LOTE_SUBIDA, type Persona, type RegistroSync, registroValido,
  type RespuestaBajada, TABLAS_ENTREGA,
} from "@opengains/core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { crearInvitacion, rutasAcceso } from "./acceso";
import { autenticacion, type Entorno } from "./auth";
import { rutasAvisos } from "./avisos";
import { rutasCompartido } from "./compartido";
import type { Config } from "./config";
import type { Sql } from "./db";
import { guardar, nombreValido } from "./registros";
import { recepcionSalud, rutasSalud } from "./salud";

type Fila = { tabla: string; id: string; actualizado: string; datos: Record<string, unknown>; seq: string };

const idValido = (x: unknown): x is string => typeof x === "string" && /^[\w-]{1,64}$/.test(x);

export function crearApp(sql: Sql, config: Config) {
  const app = new Hono<Entorno>();

  app.onError((e, c) => {
    console.error(e);
    return c.json({ error: "interno" }, 500);
  });

  // Sin identidad: la usa el healthcheck del contenedor.
  app.get("/api/salud", async (c) => {
    await sql`select 1`;
    return c.json({ ok: true });
  });

  // Una línea por petición: ruta, estado y tiempo; nunca cabeceras ni datos (la salud del contenedor va antes y no pasa por aquí).
  app.use("/api/*", async (c, next) => {
    const t = Date.now();
    await next();
    const extra = c.req.path.startsWith("/api/apple-health/")
      ? ` ${c.req.header("content-length") ?? "?"} B app ${c.req.header("x-app-version") ?? "?"} dispositivo ${(c.req.header("x-device-id") ?? "?").slice(0, 8)}` : "";
    console.log(`[api] ${c.req.method} ${c.req.path} ${c.res.status} ${Date.now() - t} ms${extra}`);
  });

  // HealthySync no tiene sesión: se identifica con su token.
  recepcionSalud(app, sql);

  const conAccess = !!config.accessEquipo;
  if (!conAccess) rutasAcceso(app, sql, config);

  app.use("/api/*", autenticacion(config, sql));

  /** Enlace para que otra persona cree su cuenta. */
  if (!conAccess) app.post("/api/invitaciones", async (c) => c.json({ enlace: await crearInvitacion(sql, config.origen) }));

  /**
   * Solo con Cloudflare Access: volver a entrar con la sesión caducada. Una recarga no sirve: el service worker contesta las navegaciones con
   * el index.html guardado y nunca llegan a Access. Esta ruta sí va a la red (sw.ts deja pasar /api/): Access pide el código,
   * vuelve aquí y desde aquí se va a la pantalla en la que se estaba.
   */
  app.get("/api/entrar", (c) => {
    const volver = c.req.query("volver") ?? "/";
    const valida = /^\/(?![/\\])/.test(volver) && !volver.startsWith("/api/");
    return c.redirect(valida ? volver : "/", 302);
  });

  const cuentaDe = async (email: string) =>
    (await sql<{ perfil_id: string; nombre: string }[]>`select perfil_id, nombre from cuentas where email = ${email}`)[0] ?? null;

  /** Quién soy y a qué perfil está unida mi cuenta (null si es la primera vez). */
  app.get("/api/yo", async (c) => {
    const cuenta = await cuentaDe(c.get("email"));
    const r: Cuenta = { email: c.get("email"), propia: !conAccess, perfil: cuenta ? { perfilId: cuenta.perfil_id, nombre: cuenta.nombre } : null };
    return c.json(r);
  });

  /** Primera vez: el móvil une la cuenta a su perfil local. Si ya estaba unida, se devuelve la existente. */
  app.post("/api/yo", async (c) => {
    const b = await c.req.json<{ perfilId?: unknown; nombre?: unknown }>().catch(() => ({} as Record<string, unknown>));
    const email = c.get("email");
    const previa = await cuentaDe(email);
    if (previa) return c.json({ perfilId: previa.perfil_id, nombre: previa.nombre } satisfies Persona);
    if (!idValido(b.perfilId) || !nombreValido(b.nombre)) return c.json({ error: "datos" }, 400);
    const ocupado = await sql`select 1 from cuentas where perfil_id = ${b.perfilId}`;
    if (ocupado.length) return c.json({ error: "perfil_ocupado" }, 409);
    await sql`insert into cuentas (email, perfil_id, nombre) values (${email}, ${b.perfilId}, ${b.nombre.trim()}) on conflict do nothing`;
    const cuenta = (await cuentaDe(email))!;
    return c.json({ perfilId: cuenta.perfil_id, nombre: cuenta.nombre } satisfies Persona);
  });

  // A partir de aquí, la cuenta tiene que estar unida a un perfil.
  const conPerfil = async (email: string) => (await cuentaDe(email))?.perfil_id ?? null;

  app.post("/api/sync/subir", bodyLimit({ maxSize: 8 * 1024 * 1024 }), async (c) => {
    const perfilId = await conPerfil(c.get("email"));
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const b = await c.req.json<{ registros?: unknown }>().catch(() => ({} as { registros?: unknown }));
    const registros = Array.isArray(b.registros) ? b.registros : null;
    if (!registros || registros.length > LOTE_SUBIDA) return c.json({ error: "datos" }, 400);
    if (!registros.every(registroValido)) return c.json({ error: "datos" }, 400);
    if (!registros.every((r) => esDelPerfil(r, perfilId))) return c.json({ error: "ajeno" }, 403);
    const aplicados = await sql.begin((tx) => guardar(tx, perfilId, registros));
    return c.json({ recibidos: registros.length, aplicados });
  });

  app.get("/api/sync/bajar", async (c) => {
    const perfilId = await conPerfil(c.get("email"));
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const desde = Math.max(0, Number(c.req.query("desde") ?? 0) || 0);
    // Hasta LOTE_BAJADA registros y BYTES_LOTE de datos (el primero entra siempre, pese lo que pese).
    const filas = await sql<Fila[]>`
      select tabla, id, actualizado, datos, seq from (
        select tabla, id, actualizado, datos, seq, tamano, sum(tamano) over (order by seq) - tamano as antes
        from registros where perfil_id = ${perfilId} and seq > ${desde}
      ) x where antes = 0 or antes + tamano <= ${BYTES_LOTE} order by seq limit ${LOTE_BAJADA + 1}`;
    const lote = filas.slice(0, LOTE_BAJADA);
    const ultimo = (await sql<{ ultimo: string | null }[]>`select max(seq) as ultimo from registros where perfil_id = ${perfilId} and seq > ${desde}`)[0]?.ultimo;
    const mas = lote.length > 0 && Number(lote.at(-1)!.seq) < Number(ultimo);
    const r: RespuestaBajada = {
      registros: lote.map((f) => ({ tabla: f.tabla as RegistroSync["tabla"], id: f.id, actualizado: Number(f.actualizado), datos: f.datos })),
      hasta: lote.length ? Number(lote.at(-1)!.seq) : desde,
      mas,
    };
    return c.json(r);
  });

  rutasSalud(app, sql, conPerfil);
  rutasAvisos(app, sql, conPerfil, config);
  rutasCompartido(app, sql, conPerfil);

  /** Personas con cuenta, para elegir pareja. */
  app.get("/api/personas", async (c) => {
    const filas = await sql<{ perfil_id: string; nombre: string }[]>`
      select perfil_id, nombre from cuentas where email <> ${c.get("email")} order by lower(nombre)`;
    return c.json(filas.map((f) => ({ perfilId: f.perfil_id, nombre: f.nombre })) satisfies Persona[]);
  });

  /**
   * Modo Pareja: quien registró el entreno envía a su pareja la parte de esa persona. El id lo pone el
   * móvil (uno por sesión), así que reintentar el envío no crea una segunda entrega.
   */
  app.post("/api/entregas", bodyLimit({ maxSize: 4 * 1024 * 1024 }), async (c) => {
    const de = await conPerfil(c.get("email"));
    if (!de) return c.json({ error: "sin_perfil" }, 403);
    const b = await c.req.json<{ id?: unknown; para?: unknown; registros?: unknown }>().catch(() => ({} as Record<string, unknown>));
    if (!idValido(b.id) || !idValido(b.para) || !Array.isArray(b.registros) || b.registros.length > LOTE_SUBIDA) return c.json({ error: "datos" }, 400);
    if (b.para === de) return c.json({ error: "datos" }, 400);
    const para = b.para;
    const registros = b.registros;
    if (!registros.every(registroValido)) return c.json({ error: "datos" }, 400);
    if (!registros.every((r) => (TABLAS_ENTREGA as readonly string[]).includes(r.tabla) && esDelPerfil(r, para))) return c.json({ error: "ajeno" }, 403);
    if (!(await sql`select 1 from cuentas where perfil_id = ${para}`).length) return c.json({ error: "sin_destinatario" }, 404);
    const res = await sql`insert into entregas (id, de, para, registros) values (${b.id}, ${de}, ${para}, ${sql.json(registros as never)})
      on conflict (id) do nothing`;
    return c.json({ nueva: res.count === 1 });
  });

  app.get("/api/entregas", async (c) => {
    const yo = await conPerfil(c.get("email"));
    if (!yo) return c.json({ error: "sin_perfil" }, 403);
    const filas = await sql<{ id: string; de: string; nombre: string | null; creada: Date; registros: RegistroSync[] }[]>`
      select e.id, e.de, c.nombre, e.creada, e.registros from entregas e left join cuentas c on c.perfil_id = e.de
      where e.para = ${yo} and e.estado = 'pendiente' order by e.creada`;
    return c.json(filas.map((f) => ({
      id: f.id, de: { perfilId: f.de, nombre: f.nombre ?? "Alguien" }, creada: f.creada.toISOString(), registros: f.registros,
    })) satisfies EntregaPendiente[]);
  });

  /** Aceptar: el entreno entra en mi partición (y de ahí, en mis móviles con la siguiente descarga). */
  app.post("/api/entregas/:id/aceptar", async (c) => {
    const yo = await conPerfil(c.get("email"));
    if (!yo) return c.json({ error: "sin_perfil" }, 403);
    const id = c.req.param("id");
    const ok = await sql.begin(async (tx) => {
      const [e] = await tx<{ registros: RegistroSync[] }[]>`
        select registros from entregas where id = ${id} and para = ${yo} and estado = 'pendiente' for update`;
      if (!e) return false;
      await guardar(tx, yo, e.registros.filter((r) => registroValido(r) && esDelPerfil(r, yo)));
      await tx`update entregas set estado = 'aceptada' where id = ${id}`;
      return true;
    });
    return ok ? c.json({ ok: true }) : c.json({ error: "no_existe" }, 404);
  });

  app.post("/api/entregas/:id/rechazar", async (c) => {
    const yo = await conPerfil(c.get("email"));
    if (!yo) return c.json({ error: "sin_perfil" }, 403);
    const res = await sql`update entregas set estado = 'rechazada' where id = ${c.req.param("id")} and para = ${yo} and estado = 'pendiente'`;
    return res.count ? c.json({ ok: true }) : c.json({ error: "no_existe" }, 404);
  });

  return app;
}
