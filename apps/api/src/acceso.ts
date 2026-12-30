// Cuentas propias: email y contraseña, por invitación. Con Cloudflare Access configurado no se usan (ver auth.ts).
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Config } from "./config";
import type { Entorno } from "./auth";
import type { Sql } from "./db";

const DIA = 86_400_000;
const DURA_SESION = 180 * DIA, DURA_INVITACION = 2 * DIA;
export const COOKIE = "sesion";
const LARGO_CLAVE = { min: 8, max: 200 };

/** De los tokens solo se guarda el resumen: con una copia de la base no se puede entrar. */
const resumen = (token: string) => createHash("sha256").update(token).digest("hex");
const derivar = (clave: string, sal: Buffer) => new Promise<Buffer>((si, no) =>
  scrypt(clave.normalize("NFKC"), sal, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : si(k))));
export async function cifrarClave(clave: string) {
  const sal = randomBytes(16);
  return `${sal.toString("base64")}:${(await derivar(clave, sal)).toString("base64")}`;
}
async function claveCorrecta(clave: string, guardada: string) {
  const [sal, k] = guardada.split(":").map((x) => Buffer.from(x, "base64"));
  return timingSafeEqual(await derivar(clave, sal!), k!);
}
/** Para tardar lo mismo cuando el email no existe, y no decir así quién tiene cuenta. */
const SENUELO = cifrarClave(randomBytes(12).toString("hex"));

const emailValido = (x: unknown): x is string => typeof x === "string" && x.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim());
const claveValida = (x: unknown): x is string => typeof x === "string" && x.length >= LARGO_CLAVE.min && x.length <= LARGO_CLAVE.max;

/** Enlace para crear una cuenta o, si lleva email, para poner una contraseña nueva a esa cuenta. Vale una vez y dos días. */
export async function crearInvitacion(sql: Sql, origen: string, email: string | null = null) {
  const token = randomBytes(24).toString("base64url");
  await sql`delete from invitaciones where caduca < ${Date.now()}`;
  await sql`insert into invitaciones (hash, email, caduca) values (${resumen(token)}, ${email}, ${Date.now() + DURA_INVITACION})`;
  // Detrás de #: el navegador no lo manda al servidor y no queda en ningún registro.
  return `${origen}/entrar#${token}`;
}

/** El email de la sesión abierta, o null. */
export async function emailDeSesion(sql: Sql, c: Context): Promise<string | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const [s] = await sql<{ email: string }[]>`select email from sesiones_acceso where hash = ${resumen(token)} and caduca > ${Date.now()}`;
  return s?.email ?? null;
}

/** Intentos fallidos por clave en los últimos 15 minutos, en memoria: basta con un solo proceso. */
export function crearLimite(max: number, ventana = 15 * 60_000) {
  const fallos = new Map<string, number[]>();
  const recientes = (k: string) => (fallos.get(k) ?? []).filter((t) => t > Date.now() - ventana);
  return {
    pasado: (k: string) => recientes(k).length >= max,
    fallo(k: string) {
      if (fallos.size > 10_000) for (const x of fallos.keys()) if (!recientes(x).length) fallos.delete(x);
      fallos.set(k, [...recientes(k), Date.now()]);
    },
    limpiar: (k: string) => void fallos.delete(k),
  };
}

/** Rutas sin sesión: van antes de la autenticación. */
export function rutasAcceso(app: Hono<Entorno>, sql: Sql, config: Config) {
  const porIp = crearLimite(20), porEmail = crearLimite(8);
  const ip = (c: Context) => (config.cabeceraIp && c.req.header(config.cabeceraIp)) || "local";
  const cuerpo = async (c: Context) => {
    const b = await c.req.json<Record<string, unknown>>().catch(() => null);
    return b && typeof b === "object" && !Array.isArray(b) ? b : {};
  };
  const abrir = async (c: Context, email: string) => {
    const token = randomBytes(32).toString("base64url");
    await sql`delete from sesiones_acceso where caduca < ${Date.now()}`;
    await sql`insert into sesiones_acceso (hash, email, caduca) values (${resumen(token)}, ${email}, ${Date.now() + DURA_SESION})`;
    setCookie(c, COOKIE, token, { httpOnly: true, secure: config.segura, sameSite: "Lax", path: "/", maxAge: DURA_SESION / 1000 });
  };

  // Un formulario de otra web no puede mandar JSON sin permiso (CORS): con eso no puede abrir ni cerrar sesiones.
  app.use("/api/acceso/*", async (c, next) => {
    if (c.req.method === "POST" && !c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "datos" }, 415);
    await next();
  });

  app.post("/api/acceso/entrar", async (c) => {
    const { email: e, clave } = await cuerpo(c);
    if (!emailValido(e) || typeof clave !== "string" || clave.length > LARGO_CLAVE.max) return c.json({ error: "credenciales" }, 403);
    const email = e.trim().toLowerCase(), quien = ip(c);
    if (porIp.pasado(quien) || porEmail.pasado(email)) return c.json({ error: "intentos" }, 429);
    // Se cuenta antes de comprobar, para que muchas peticiones a la vez no se salten el límite.
    porIp.fallo(quien); porEmail.fallo(email);
    const [cuenta] = await sql<{ clave: string }[]>`select clave from credenciales where email = ${email}`;
    const bien = await claveCorrecta(clave, cuenta?.clave ?? (await SENUELO));
    if (!cuenta || !bien) return c.json({ error: "credenciales" }, 403);
    porIp.limpiar(quien); porEmail.limpiar(email);
    await abrir(c, email);
    return c.json({ ok: true });
  });

  /** Para qué sirve un enlace: cuenta nueva (`email` null) o contraseña nueva. */
  app.post("/api/acceso/invitacion", async (c) => {
    const { token } = await cuerpo(c);
    const [i] = typeof token === "string" ? await sql<{ email: string | null }[]>`select email from invitaciones where hash = ${resumen(token)} and caduca > ${Date.now()}` : [];
    return i ? c.json({ email: i.email }) : c.json({ error: "invitacion" }, 404);
  });

  app.post("/api/acceso/cuenta", async (c) => {
    const { token, email: e, clave } = await cuerpo(c);
    if (typeof token !== "string") return c.json({ error: "invitacion" }, 404);
    if (!claveValida(clave)) return c.json({ error: "clave" }, 400);
    const quien = ip(c);
    if (porIp.pasado(quien)) return c.json({ error: "intentos" }, 429);
    const [previa] = await sql<{ email: string | null }[]>`select email from invitaciones where hash = ${resumen(token)} and caduca > ${Date.now()}`;
    if (!previa) { porIp.fallo(quien); return c.json({ error: "invitacion" }, 404); }
    if (previa.email === null && !emailValido(e)) return c.json({ error: "email" }, 400);
    const email = previa.email ?? (e as string).trim().toLowerCase(), cifrada = await cifrarClave(clave);
    const r = await sql.begin(async (tx) => {
      // Borrarla es lo que la gasta: de dos peticiones a la vez, solo una la encuentra.
      if (!(await tx`delete from invitaciones where hash = ${resumen(token)} returning 1`).length) return "invitacion";
      if (previa.email === null) {
        if ((await tx`insert into credenciales (email, clave) values (${email}, ${cifrada}) on conflict do nothing`).count) return null;
        throw new Repetida();
      }
      await tx`update credenciales set clave = ${cifrada} where email = ${email}`;
      await tx`delete from sesiones_acceso where email = ${email}`; // con la contraseña nueva se cierra lo que hubiera abierto
      return null;
    }).catch((x) => { if (x instanceof Repetida) return "repetido"; throw x; });
    if (r) return c.json({ error: r }, r === "repetido" ? 409 : 404);
    await abrir(c, email);
    return c.json({ ok: true });
  });

  app.post("/api/acceso/salir", async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await sql`delete from sesiones_acceso where hash = ${resumen(token)}`;
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ ok: true });
  });
}
/** La cuenta ya existe: se deshace todo y la invitación sigue valiendo. */
class Repetida extends Error {}
