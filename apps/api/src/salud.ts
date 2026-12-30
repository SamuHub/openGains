// Salud del iPhone: HealthySync envía pasos, distancia, pisos, peso y grasa con un token propio
// de cada persona.
import { createHash, randomBytes } from "node:crypto";
import {
  type ConexionSalud, diaEnZona, DIAS_MAX_MUESTRAS, DIAS_MAX_RESUMEN, esDeBascula, leerLoteHealthySync, type MuestraLeida,
  pesadasPorDia, type RespuestaDias, type RespuestaMuestras, TIPOS_BASCULA, TIPOS_MOVIMIENTO, totalesPorDia,
} from "@opengains/core";
import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Entorno } from "./auth";
import type postgres from "postgres";
import type { Sql } from "./db";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const DIA = 86_400_000;
/** Zona si el iPhone aún no ha mandado la suya: la de la instalación. */
const ZONA_POR_DEFECTO = process.env.TZ || "Europe/Madrid";

type FilaMuestra = { tipo: MuestraLeida["tipo"]; valor: number; inicio: string; fin: string; fuente: string; diario: boolean };
const leida = (f: FilaMuestra): MuestraLeida => ({ tipo: f.tipo, valor: f.valor, inicio: Number(f.inicio), fin: Number(f.fin), fuente: f.fuente, diario: f.diario });

/**
 * Rehace los totales de los días que tocan `desde`–`hasta` (ms) en la zona del iPhone. Lee dos días más por cada
 * lado, porque una muestra puede empezar el día anterior, y cuenta una sola vez la misma muestra de dos iPhone.
 */
async function recalcularDias(tx: postgres.TransactionSql, perfilId: string, zona: string, desde: number, hasta: number) {
  const diaDe = diaEnZona(zona);
  const d0 = diaDe(desde), d1 = diaDe(hasta);
  const filas = await tx<FilaMuestra[]>`
    select distinct on (id) tipo, valor, inicio, fin, fuente, diario from salud_muestras
    where perfil_id = ${perfilId} and tipo = any(${[...TIPOS_MOVIMIENTO]}) and fin > ${desde - 2 * DIA} and inicio < ${hasta + 2 * DIA}
    order by id, inicio`;
  const dias = totalesPorDia(filas.map(leida), diaDe).filter((d) => d.dia >= d0 && d.dia <= d1);
  await tx`delete from salud_dias where perfil_id = ${perfilId} and dia between ${d0} and ${d1}`;
  if (dias.length) {
    await tx`insert into salud_dias ${tx(dias.map((d) => ({ perfil_id: perfilId, ...d })), "perfil_id", "dia", "pasos", "metros", "pisos")}`;
  }
}

/**
 * Lleva las pesadas de Salud de unos días al historial de peso de nutrición, que sigue siendo el único. Está
 * en la misma base, y así la muestra y la medida se guardan a la vez. Solo toca el peso, la grasa y el origen: lo
 * añadido a mano en «Completar» se conserva. Sobre una medida escrita a mano manda Salud, y si se borran en Salud
 * todas las pesadas de un día, su medida se va. Sin cuenta en nutrición no hace nada (se hará al arrancar o con el
 * siguiente envío de esos días).
 */
async function pasarPesadas(tx: postgres.TransactionSql, perfilId: string, zona: string, instantes: readonly number[]) {
  if (!instantes.length) return;
  const [{ hay }] = await tx<[{ hay: boolean }]>`select to_regclass('nutricion.weight_entries') is not null as hay`;
  if (!hay) return;
  const [u] = await tx<{ id: string }[]>`
    select u.id from nutricion.users u join cuentas c on lower(u.email) = lower(c.email) where c.perfil_id = ${perfilId}`;
  if (!u) return;
  const diaDe = diaEnZona(zona);
  const dias = new Set(instantes.map(diaDe));
  const desde = instantes.reduce((a, b) => Math.min(a, b)), hasta = instantes.reduce((a, b) => Math.max(a, b));
  const filas = await tx<FilaMuestra[]>`
    select distinct on (id) tipo, valor, inicio, fin, fuente, diario from salud_muestras
    where perfil_id = ${perfilId} and tipo = any(${[...TIPOS_BASCULA]}) and inicio between ${desde - 2 * DIA} and ${hasta + 2 * DIA}
    order by id, inicio`;
  const pesadas = pesadasPorDia(filas.map(leida), diaDe).filter((p) => dias.has(p.dia));
  for (const p of pesadas) {
    await tx`insert into nutricion.weight_entries as w (id, user_id, measured_on, weight_kg, body_fat_pct, source)
      values (gen_random_uuid(), ${u.id}, ${p.dia}, round(${p.kg}::numeric, 2), round(${p.grasaPct}::numeric, 2), 'health')
      on conflict (user_id, measured_on) do update set weight_kg = excluded.weight_kg, source = 'health',
        body_fat_pct = case when w.source = 'health' then excluded.body_fat_pct else coalesce(excluded.body_fat_pct, w.body_fat_pct) end`;
  }
  const conPesada = new Set(pesadas.map((p) => p.dia));
  const sin = [...dias].filter((d) => !conPesada.has(d));
  if (sin.length) await tx`delete from nutricion.weight_entries where user_id = ${u.id} and source = 'health' and measured_on = any(${sin}::date[])`;
}

/**
 * Al arrancar, repasa las pesadas de Salud guardadas: así llegan las que se recibieron antes de que la persona tuviera
 * cuenta en nutrición. Con todo pasado no cambia nada.
 */
export async function repasarPesadas(sql: Sql) {
  const perfiles = await sql<{ perfil_id: string; zona: string | null; instantes: string[] }[]>`
    select m.perfil_id, (select zona from salud_tokens t where t.perfil_id = m.perfil_id) as zona, array_agg(m.inicio) as instantes
    from salud_muestras m where m.tipo = 'peso' group by m.perfil_id`;
  for (const p of perfiles) {
    await sql.begin((tx) => pasarPesadas(tx, p.perfil_id, p.zona ?? ZONA_POR_DEFECTO, p.instantes.map(Number)));
  }
}

/**
 * Totales de los perfiles con muestras y sin ningún día (las recibidas antes de la migración 4). Se llama al arrancar;
 * con los días ya hechos no hace nada.
 */
export async function rellenarDiasSalud(sql: Sql) {
  const pendientes = await sql<{ perfil_id: string; desde: string; hasta: string; zona: string | null }[]>`
    select m.perfil_id, min(m.inicio) as desde, max(m.fin) as hasta, (select zona from salud_tokens t where t.perfil_id = m.perfil_id) as zona
    from salud_muestras m
    where m.tipo = any(${[...TIPOS_MOVIMIENTO]}) and not exists (select 1 from salud_dias d where d.perfil_id = m.perfil_id)
    group by m.perfil_id`;
  for (const p of pendientes) {
    await sql.begin((tx) => recalcularDias(tx, p.perfil_id, p.zona ?? ZONA_POR_DEFECTO, Number(p.desde), Number(p.hasta)));
  }
}

/**
 * `POST /api/apple-health/sync`, el contrato de HealthySync. No pasa por Access (su regla deja pasar esta ruta):
 * quien llama se identifica con `Authorization: Bearer <token>`, y el token dice de qué perfil son los datos.
 */
export function recepcionSalud(app: Hono<Entorno>, sql: Sql) {
  app.post("/api/apple-health/sync", bodyLimit({ maxSize: 4 * 1024 * 1024 }), async (c) => {
    const token = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
    const fila = token ? (await sql<{ perfil_id: string; zona: string | null }[]>`select perfil_id, zona from salud_tokens where hash = ${hash(token)}`)[0] : undefined;
    if (!fila) return c.json({ error: "token" }, 401);
    const lote = leerLoteHealthySync(await c.req.json().catch(() => null), c.req.header("x-device-id"));
    if (!lote) return c.json({ error: "datos" }, 400);
    const perfilId = fila.perfil_id;
    const zona = lote.zona ?? fila.zona ?? ZONA_POR_DEFECTO;
    const ahora = Date.now();
    const r = await sql.begin(async (tx) => {
      let received = 0, duplicates = 0, deleted = 0;
      // Periodo que cambia (lo recibido y lo borrado): sus días se vuelven a sumar. Las pesadas van aparte.
      let desde = Infinity, hasta = -Infinity;
      const pesadas: number[] = [];
      const cambia = (tipo: MuestraLeida["tipo"], inicio: number, fin: number) => {
        if (esDeBascula(tipo)) pesadas.push(inicio);
        else { desde = Math.min(desde, inicio); hasta = Math.max(hasta, fin); }
      };
      for (const m of lote.muestras) cambia(m.tipo, m.inicio, m.fin);
      if (lote.muestras.length) {
        const filas = lote.muestras.map((m) => ({ perfil_id: perfilId, dispositivo: lote.dispositivo, ...m }));
        const res = await tx<{ nueva: boolean }[]>`
          insert into salud_muestras ${tx(filas, "perfil_id", "dispositivo", "id", "tipo", "valor", "inicio", "fin", "fuente", "diario")}
          on conflict (perfil_id, dispositivo, id) do update
            set tipo = excluded.tipo, valor = excluded.valor, inicio = excluded.inicio, fin = excluded.fin,
                fuente = excluded.fuente, diario = excluded.diario
          returning (xmax = 0) as nueva`;
        received = res.filter((x) => x.nueva).length;
        duplicates = res.length - received;
      }
      if (lote.borrados.length) {
        const quitadas = await tx<{ tipo: MuestraLeida["tipo"]; inicio: string; fin: string }[]>`delete from salud_muestras
          where perfil_id = ${perfilId} and dispositivo = ${lote.dispositivo} and id = any(${lote.borrados})
          returning tipo, inicio, fin`;
        deleted = quitadas.length;
        for (const q of quitadas) cambia(q.tipo, Number(q.inicio), Number(q.fin));
      }
      if (desde <= hasta) await recalcularDias(tx, perfilId, zona, desde, hasta);
      await pasarPesadas(tx, perfilId, zona, pesadas);
      if (lote.tipos.length) {
        const filas = lote.tipos.map((t) => ({ perfil_id: perfilId, ...t, ultimo: ahora }));
        await tx`insert into salud_tipos ${tx(filas, "perfil_id", "tipo", "unidad", "guardado", "veces", "ultimo")}
          on conflict (perfil_id, tipo, unidad, guardado) do update set veces = salud_tipos.veces + excluded.veces, ultimo = excluded.ultimo`;
      }
      await tx`update salud_tokens set ultimo_envio = ${ahora}, zona = ${zona} where perfil_id = ${perfilId}`;
      return { received, duplicates, deleted };
    });
    return c.json({ ok: true, ...r });
  });
}

/** Rutas de la web (detrás de Access): conectar HealthySync y leer las muestras. */
export function rutasSalud(app: Hono<Entorno>, sql: Sql, conPerfil: (email: string) => Promise<string | null>) {
  const perfil = async (c: Context<Entorno>) => conPerfil(c.get("email"));

  app.get("/api/iphone", async (c) => {
    const perfilId = await perfil(c);
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const [t] = await sql<{ creado: string; ultimo_envio: string | null }[]>`
      select creado, ultimo_envio from salud_tokens where perfil_id = ${perfilId}`;
    // Los tipos recibidos se conservan al desconectar (salvo con «borrar»): dicen qué manda el iPhone.
    const tipos = (await sql<{ tipo: string; unidad: string; guardado: boolean; veces: string }[]>`
      select tipo, unidad, guardado, veces from salud_tipos where perfil_id = ${perfilId} order by veces desc, tipo limit 100`)
      .map((x) => ({ tipo: x.tipo, unidad: x.unidad, guardado: x.guardado, veces: Number(x.veces) }));
    const r: ConexionSalud = t
      ? { conectado: true, creado: Number(t.creado), ultimoEnvio: t.ultimo_envio === null ? null : Number(t.ultimo_envio), tipos }
      : { conectado: false, creado: null, ultimoEnvio: null, tipos };
    return c.json(r);
  });

  /** Token nuevo: sustituye al anterior, que deja de valer. Solo se ve ahora; la base guarda su hash. */
  app.post("/api/iphone/token", async (c) => {
    const perfilId = await perfil(c);
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const token = `opengains_${randomBytes(24).toString("base64url")}`;
    await sql`insert into salud_tokens (perfil_id, hash, creado) values (${perfilId}, ${hash(token)}, ${Date.now()})
      on conflict (perfil_id) do update set hash = excluded.hash, creado = excluded.creado, ultimo_envio = null`;
    return c.json({ token });
  });

  /**
   * Desconectar: el token deja de valer. Con `borrar`, también se borran las muestras recibidas; las medidas que ya
   * pasaron al historial de peso se quedan en él.
   */
  app.post("/api/iphone/desconectar", async (c) => {
    const perfilId = await perfil(c);
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const b = await c.req.json<{ borrar?: unknown }>().catch(() => ({} as { borrar?: unknown }));
    await sql.begin(async (tx) => {
      await tx`delete from salud_tokens where perfil_id = ${perfilId}`;
      if (b.borrar === true) {
        await tx`delete from salud_muestras where perfil_id = ${perfilId}`;
        await tx`delete from salud_dias where perfil_id = ${perfilId}`;
        await tx`delete from salud_tipos where perfil_id = ${perfilId}`;
      }
    });
    return c.json({ ok: true });
  });

  /**
   * Muestras de movimiento de un periodo (`desde` y `hasta` en ms). Si dos iPhone de la misma persona envían la misma muestra
   * (Salud se sincroniza por iCloud), cuenta una sola vez: el id de HealthKit es el mismo.
   */
  app.get("/api/iphone/muestras", async (c) => {
    const perfilId = await perfil(c);
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const desde = Number(c.req.query("desde")), hasta = Number(c.req.query("hasta"));
    if (!Number.isSafeInteger(desde) || !Number.isSafeInteger(hasta) || hasta <= desde || hasta - desde > DIAS_MAX_MUESTRAS * 86_400_000) {
      return c.json({ error: "datos" }, 400);
    }
    const filas = await sql<FilaMuestra[]>`
      select distinct on (id) tipo, valor, inicio, fin, fuente, diario from salud_muestras
      where perfil_id = ${perfilId} and tipo = any(${[...TIPOS_MOVIMIENTO]}) and fin > ${desde} and inicio < ${hasta}
      order by id, inicio`;
    const r: RespuestaMuestras = { muestras: filas.map(leida).sort((a, b) => a.inicio - b.inicio) };
    return c.json(r);
  });

  /** Totales de cada día con datos entre `desde` y `hasta` (AAAA-MM-DD, ambos incluidos), hasta 400 días de una vez. */
  app.get("/api/iphone/dias", async (c) => {
    const perfilId = await perfil(c);
    if (!perfilId) return c.json({ error: "sin_perfil" }, 403);
    const desde = c.req.query("desde") ?? "", hasta = c.req.query("hasta") ?? "";
    const fecha = /^\d{4}-\d{2}-\d{2}$/;
    const dias = (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA;
    if (!fecha.test(desde) || !fecha.test(hasta) || !(dias >= 0 && dias < DIAS_MAX_RESUMEN)) return c.json({ error: "datos" }, 400);
    const filas = await sql<{ dia: string; pasos: number; metros: number; pisos: number | null }[]>`
      select dia, pasos, metros, pisos from salud_dias where perfil_id = ${perfilId} and dia between ${desde} and ${hasta} order by dia`;
    const r: RespuestaDias = { dias: filas.map((f) => ({ dia: f.dia, pasos: f.pasos, metros: f.metros, pisos: f.pisos })) };
    return c.json(r);
  });
}
