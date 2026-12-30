import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearInvitacion } from "./acceso";
import { crearApp } from "./app";
import { clavesPropias } from "./avisos";
import type { Config } from "./config";
import { conectar, migrar, type Sql } from "./db";

// En su propia base, para poder ir a la vez que api.test.ts.
const url = process.env.TEST_DATABASE_URL;
const config: Config = { puerto: 0, databaseUrl: "", entorno: "production", accessEquipo: "", accessAud: "", emailDesarrollo: "", vapid: null, origen: "https://opengains.example.org", segura: true, cabeceraIp: "x-real-ip" };

describe.skipIf(!url)("Cuentas propias", () => {
  let sql: Sql, admin: Sql, app: ReturnType<typeof crearApp>;
  let visita = 0;
  const pedir = (ruta: string, cuerpo?: unknown, op: { cookie?: string; ip?: string; tipo?: string } = {}) => app.request(ruta, {
    method: cuerpo === undefined ? "GET" : "POST",
    headers: { "content-type": op.tipo ?? "application/json", "x-real-ip": op.ip ?? `10.0.0.${++visita}`, ...(op.cookie ? { cookie: op.cookie } : {}) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const cookieDe = (r: Response) => r.headers.get("set-cookie")!.split(";")[0]!;
  const token = async (email: string | null = null) => (await crearInvitacion(sql, config.origen, email)).split("#")[1]!;
  const entrar = (email: string, clave: string, ip?: string) => pedir("/api/acceso/entrar", { email, clave }, { ip });

  beforeAll(async () => {
    admin = conectar(url!);
    await admin.unsafe("drop database if exists opengains_acceso with (force)");
    await admin.unsafe("create database opengains_acceso");
    sql = conectar(Object.assign(new URL(url!), { pathname: "/opengains_acceso" }).href);
    await migrar(sql);
    app = crearApp(sql, config);
  });
  afterAll(async () => { await sql?.end(); await admin?.unsafe("drop database if exists opengains_acceso with (force)"); await admin?.end(); });

  it("la invitación crea una cuenta, abre su sesión y no vale dos veces", async () => {
    const t = await token();
    expect(await (await pedir("/api/acceso/invitacion", { token: t })).json()).toEqual({ email: null });
    expect((await pedir("/api/acceso/cuenta", { token: t, email: "ana@x.es", clave: "corta" })).status).toBe(400);
    expect((await pedir("/api/acceso/cuenta", { token: t, email: "ana", clave: "contraseña1" })).status).toBe(400);
    const r = await pedir("/api/acceso/cuenta", { token: t, email: " Ana@X.es ", clave: "contraseña1" });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toMatch(/HttpOnly.*Secure.*SameSite=Lax/);
    expect(await (await pedir("/api/yo", undefined, { cookie: cookieDe(r) })).json()).toEqual({ email: "ana@x.es", propia: true, perfil: null });
    expect((await pedir("/api/acceso/cuenta", { token: t, email: "eva@x.es", clave: "contraseña1" })).status).toBe(404);
    expect((await pedir("/api/acceso/invitacion", { token: t })).status).toBe(404);
  });

  it("de dos peticiones a la vez con el mismo enlace, solo una crea la cuenta", async () => {
    const t = await token();
    const rs = await Promise.all(["uno@x.es", "dos@x.es"].map((email) => pedir("/api/acceso/cuenta", { token: t, email, clave: "contraseña1" })));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 404]);
  });

  it("un email repetido no gasta la invitación ni cambia la contraseña de nadie", async () => {
    const t = await token();
    expect((await pedir("/api/acceso/cuenta", { token: t, email: "ana@x.es", clave: "otra-contraseña" })).status).toBe(409);
    expect((await entrar("ana@x.es", "otra-contraseña")).status).toBe(403);
    expect((await pedir("/api/acceso/invitacion", { token: t })).status).toBe(200);
  });

  it("entra con su contraseña y, al salir, la sesión deja de valer", async () => {
    expect((await entrar("ana@x.es", "mala-contraseña")).status).toBe(403);
    expect((await entrar("nadie@x.es", "contraseña1")).status).toBe(403);
    const cookie = cookieDe(await entrar("ANA@x.es", "contraseña1"));
    expect((await pedir("/api/yo", undefined, { cookie })).status).toBe(200);
    expect((await pedir("/api/acceso/salir", {}, { cookie })).status).toBe(200);
    expect((await pedir("/api/yo", undefined, { cookie })).status).toBe(401);
  });

  it("el enlace para cambiar la contraseña cierra las sesiones abiertas", async () => {
    const vieja = cookieDe(await entrar("ana@x.es", "contraseña1"));
    const t = await token("ana@x.es");
    // El email del enlace manda, aunque llegue otro.
    expect((await pedir("/api/acceso/cuenta", { token: t, email: "eva@x.es", clave: "contraseña2" })).status).toBe(200);
    expect((await pedir("/api/yo", undefined, { cookie: vieja })).status).toBe(401);
    expect((await entrar("ana@x.es", "contraseña1")).status).toBe(403);
    expect((await entrar("ana@x.es", "contraseña2")).status).toBe(200);
  });

  it("una sesión o una invitación caducadas no valen", async () => {
    const cookie = cookieDe(await entrar("ana@x.es", "contraseña2")), t = await token();
    await sql`update sesiones_acceso set caduca = 1`; await sql`update invitaciones set caduca = 1`;
    expect((await pedir("/api/yo", undefined, { cookie })).status).toBe(401);
    expect((await pedir("/api/acceso/invitacion", { token: t })).status).toBe(404);
  });

  it("invitar pide sesión", async () => {
    expect((await pedir("/api/invitaciones", {})).status).toBe(401);
    const { enlace } = await (await pedir("/api/invitaciones", {}, { cookie: cookieDe(await entrar("ana@x.es", "contraseña2")) })).json() as { enlace: string };
    expect(enlace).toMatch(/^https:\/\/opengains\.example\.org\/entrar#[\w-]{32}$/);
  });

  it("ocho fallos bloquean esa cuenta y veinte, esa dirección", async () => {
    await pedir("/api/acceso/cuenta", { token: await token(), email: "leo@x.es", clave: "contraseña1" });
    for (let i = 0; i < 8; i++) expect((await entrar("leo@x.es", "no")).status).toBe(403);
    expect((await entrar("leo@x.es", "contraseña1")).status).toBe(429);
    for (let i = 0; i < 20; i++) expect((await entrar(`n${i}@x.es`, "no", "7.7.7.7")).status).toBe(403);
    expect((await entrar("ana@x.es", "contraseña2", "7.7.7.7")).status).toBe(429);
    expect((await entrar("ana@x.es", "contraseña2")).status).toBe(200);
  }, 30_000); // casi treinta contraseñas, y cada una es lenta de comprobar

  it("un formulario de otra web no puede abrir ni cerrar sesiones", async () => {
    expect((await pedir("/api/acceso/entrar", { email: "ana@x.es", clave: "contraseña2" }, { tipo: "text/plain" })).status).toBe(415);
  });

  it("con Cloudflare Access, las cuentas propias no abren otra puerta", async () => {
    const cookie = cookieDe(await entrar("ana@x.es", "contraseña2"));
    const conAccess = crearApp(sql, { ...config, accessEquipo: "equipo.example", accessAud: "aud" });
    const yo = (ruta: string, init?: RequestInit) => conAccess.request(ruta, { ...init, headers: { cookie, "content-type": "application/json" } });
    expect((await yo("/api/yo")).status).toBe(401);
    expect((await yo("/api/acceso/entrar", { method: "POST", body: JSON.stringify({ email: "ana@x.es", clave: "contraseña2" }) })).status).toBe(401);
  });

  it("las claves de los avisos se crean una vez y no cambian", async () => {
    const una = await clavesPropias(sql, config.origen);
    expect(una).toEqual(await clavesPropias(sql, config.origen));
    expect(una).toMatchObject({ asunto: config.origen, publica: expect.stringMatching(/^[\w-]{87}$/) });
  });
});
