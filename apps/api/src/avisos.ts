// Recordatorio semanal para pesarse: ajustes de cada cuenta, suscripciones Web Push de cada móvil y el
// programador que manda los avisos a su hora.
import {
  AVISO_CADUCA, AVISO_PESARSE, diaEnZona, diaValido, type EstadoAvisos, horaValida, proximoAviso, RECORDATORIO_POR_DEFECTO, type Recordatorio,
  zonaValida,
} from "@opengains/core";
import type { Hono } from "hono";
import webpush from "web-push";
import type { Entorno } from "./auth";
import type { Config, Vapid } from "./config";
import type { Sql } from "./db";

export interface Suscripcion { endpoint: string; keys: { p256dh: string; auth: string } }
/** Manda un aviso a una suscripción y devuelve el estado HTTP del servicio push (201 si lo aceptó). */
export type Enviar = (s: Suscripcion, cuerpo: string) => Promise<number>;

/** Las claves VAPID de esta instalación: la primera vez se crean y quedan en la base, para que valgan las suscripciones de siempre. */
export async function clavesPropias(sql: Sql, origen: string): Promise<Vapid> {
  const n = webpush.generateVAPIDKeys();
  await sql`insert into claves_avisos (publica, privada) values (${n.publicKey}, ${n.privateKey}) on conflict do nothing`;
  const [k] = await sql<[{ publica: string; privada: string }]>`select publica, privada from claves_avisos`;
  return { ...k, asunto: origen };
}

/** Envío real con `web-push`: cifra el cuerpo y firma con las claves VAPID. */
export function enviarConWebPush(v: Vapid): Enviar {
  return async (s, cuerpo) => {
    try {
      const r = await webpush.sendNotification(s, cuerpo, {
        vapidDetails: { subject: v.asunto, publicKey: v.publica, privateKey: v.privada },
        TTL: AVISO_CADUCA / 1000, urgency: "normal", topic: "pesarse",
      });
      return r.statusCode;
    } catch (e) {
      if (e instanceof webpush.WebPushError) return e.statusCode;
      throw e;
    }
  };
}

const base64url = (x: unknown, max: number): x is string => typeof x === "string" && x.length > 0 && x.length <= max && /^[\w-]+=*$/.test(x);
function suscripcionValida(x: unknown): x is Suscripcion {
  const s = x as Suscripcion | null;
  if (!s || typeof s.endpoint !== "string" || s.endpoint.length > 1000 || !s.endpoint.startsWith("https://")) return false;
  return base64url(s.keys?.p256dh, 200) && base64url(s.keys?.auth, 100);
}

type FilaAviso = { activo: boolean; dia: number; hora: string; zona: string };

export function rutasAvisos(app: Hono<Entorno>, sql: Sql, conPerfil: (email: string) => Promise<string | null>, config: Config) {
  app.get("/api/avisos", async (c) => {
    const perfilId = await conPerfil(c.get("email"));
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const [f] = await sql<FilaAviso[]>`select activo, dia, hora from avisos where perfil_id = ${perfilId}`;
    const recordatorio: Recordatorio = f ? { activo: f.activo, dia: f.dia, hora: f.hora } : RECORDATORIO_POR_DEFECTO;
    return c.json({ recordatorio, clavePublica: config.vapid?.publica ?? null } satisfies EstadoAvisos);
  });

  /** Guarda el día, la hora y la zona del móvil, y calcula el próximo aviso. */
  app.post("/api/avisos", async (c) => {
    const perfilId = await conPerfil(c.get("email"));
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const b = await c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
    if (typeof b.activo !== "boolean" || !diaValido(b.dia) || !horaValida(b.hora) || !zonaValida(b.zona)) return c.json({ error: "datos" }, 400);
    const proximo = b.activo ? proximoAviso({ dia: b.dia, hora: b.hora }, Date.now(), b.zona) : null;
    await sql`insert into avisos (perfil_id, activo, dia, hora, zona, proximo) values (${perfilId}, ${b.activo}, ${b.dia}, ${b.hora}, ${b.zona}, ${proximo})
      on conflict (perfil_id) do update set activo = excluded.activo, dia = excluded.dia, hora = excluded.hora, zona = excluded.zona, proximo = excluded.proximo`;
    return c.json({ recordatorio: { activo: b.activo, dia: b.dia, hora: b.hora }, clavePublica: config.vapid?.publica ?? null } satisfies EstadoAvisos);
  });

  /** La suscripción push de este móvil. Si el navegador la reutiliza para otra cuenta, pasa a esa. */
  app.post("/api/avisos/suscripcion", async (c) => {
    const perfilId = await conPerfil(c.get("email"));
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const s = await c.req.json<unknown>().catch(() => null);
    if (!suscripcionValida(s)) return c.json({ error: "datos" }, 400);
    await sql`insert into suscripciones_push (endpoint, perfil_id, p256dh, auth, creada)
      values (${s.endpoint}, ${perfilId}, ${s.keys.p256dh}, ${s.keys.auth}, ${Date.now()})
      on conflict (endpoint) do update set perfil_id = excluded.perfil_id, p256dh = excluded.p256dh, auth = excluded.auth`;
    return c.json({ ok: true });
  });

  app.post("/api/avisos/suscripcion/borrar", async (c) => {
    const perfilId = await conPerfil(c.get("email"));
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const b = await c.req.json<{ endpoint?: unknown }>().catch(() => ({} as { endpoint?: unknown }));
    if (typeof b.endpoint !== "string") return c.json({ error: "datos" }, 400);
    await sql`delete from suscripciones_push where endpoint = ${b.endpoint} and perfil_id = ${perfilId}`;
    return c.json({ ok: true });
  });
}

/** ¿Hay ya una medida de ese día en el historial de peso de nutrición (misma base)? */
async function yaPesado(sql: Sql, perfilId: string, dia: string): Promise<boolean> {
  const [{ hay }] = await sql<[{ hay: boolean }]>`select to_regclass('nutricion.weight_entries') is not null as hay`;
  if (!hay) return false;
  return (await sql`select 1 from nutricion.weight_entries w join nutricion.users u on u.id = w.user_id
    join cuentas c on lower(c.email) = lower(u.email) where c.perfil_id = ${perfilId} and w.measured_on = ${dia}`).length > 0;
}

/**
 * Manda los avisos que han llegado a su hora. Primero, en una transacción, se los queda (pasa `proximo` a la semana
 * siguiente), así que dos vueltas a la vez no mandan dos; después envía fuera de ella. Un aviso pasado de su hora más de
 * `AVISO_CADUCA` (la API estuvo parada) no se manda, ni tampoco si la persona ya se ha pesado ese día. Las suscripciones que el servicio push da por muertas se borran.
 */
export async function enviarPendientes(sql: Sql, enviar: Enviar, ahora = Date.now()): Promise<{ enviados: number; caducados: number }> {
  const tocan = await sql.begin(async (tx) => {
    const filas = await tx<(FilaAviso & { perfil_id: string; proximo: string })[]>`
      select perfil_id, dia, hora, zona, proximo from avisos where activo and proximo <= ${ahora} for update skip locked`;
    for (const f of filas) {
      await tx`update avisos set proximo = ${proximoAviso(f, ahora, f.zona)} where perfil_id = ${f.perfil_id}`;
    }
    return filas;
  });
  let enviados = 0, caducados = 0;
  for (const f of tocan) {
    if (ahora - Number(f.proximo) > AVISO_CADUCA) { caducados++; continue; }
    if (await yaPesado(sql, f.perfil_id, diaEnZona(f.zona)(ahora))) continue;
    const subs = await sql<{ endpoint: string; p256dh: string; auth: string }[]>`
      select endpoint, p256dh, auth from suscripciones_push where perfil_id = ${f.perfil_id}`;
    let alguno = false;
    for (const s of subs) {
      const estado = await enviar({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(AVISO_PESARSE)).catch((e: unknown) => {
        console.error("[avisos] envío fallido", e instanceof Error ? e.message : e);
        return 0;
      });
      if (estado === 404 || estado === 410) await sql`delete from suscripciones_push where endpoint = ${s.endpoint}`;
      else if (estado >= 200 && estado < 300) { alguno = true; enviados++; }
    }
    if (alguno) await sql`update avisos set ultimo = ${ahora} where perfil_id = ${f.perfil_id}`;
  }
  return { enviados, caducados };
}

/** Mira cada minuto si hay avisos que mandar. Devuelve la función para pararlo. */
export function programarAvisos(sql: Sql, enviar: Enviar, cadaMs = 60_000): () => void {
  let enMarcha = false;
  const vuelta = async () => {
    if (enMarcha) return;
    enMarcha = true;
    try {
      const r = await enviarPendientes(sql, enviar);
      if (r.enviados || r.caducados) console.log(`[avisos] ${r.enviados} enviados, ${r.caducados} caducados`);
    } catch (e) {
      console.error("[avisos]", e instanceof Error ? e.message : e);
    } finally {
      enMarcha = false;
    }
  };
  const t = setInterval(() => void vuelta(), cadaMs);
  void vuelta();
  return () => clearInterval(t);
}
