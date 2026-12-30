// Pruebas de la API contra un Postgres de verdad. Se saltan si no hay TEST_DATABASE_URL:
//   docker run --rm -d --name opengains-pruebas -e POSTGRES_PASSWORD=pruebas -e POSTGRES_DB=opengains -p 127.0.0.1:55432:5432 postgres:16
//   TEST_DATABASE_URL=postgres://postgres:pruebas@127.0.0.1:55432/opengains npm test
import { AVISO_PESARSE, BYTES_LOTE, type ConexionSalud, type EstadoAvisos, type HistorialCompartido, proximoAviso, type RegistroSync, type RespuestaBajada, type RespuestaDias, type RespuestaMuestras } from "@opengains/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearApp } from "./app";
import { enviarPendientes } from "./avisos";
import type { Config } from "./config";
import { conectar, migrar, type Sql } from "./db";
import { rellenarDiasSalud, repasarPesadas } from "./salud";

const url = process.env.TEST_DATABASE_URL;
const config: Config = { puerto: 0, databaseUrl: url ?? "", entorno: "test", accessEquipo: "", accessAud: "", emailDesarrollo: "", vapid: null, origen: "https://opengains.example.org", segura: true, cabeceraIp: "x-real-ip" };

describe.skipIf(!url)("API", () => {
  let sql: Sql;
  let app: ReturnType<typeof crearApp>;
  const pedir = (email: string, ruta: string, cuerpo?: unknown) => app.request(ruta, {
    method: cuerpo === undefined ? "GET" : "POST",
    headers: { "x-opengains-email": email, "content-type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const json = async <T>(r: Response | Promise<Response>) => (await (await r).json()) as T;
  const ANA = "00000000-0000-7000-8000-00000000000a", LUIS = "00000000-0000-7000-8000-00000000000b";
  const sesion = (id: string, perfilId: string, actualizado: number, nombre = "Entreno"): RegistroSync =>
    ({ tabla: "sesiones", id, actualizado, datos: { id, perfilId, nombre, inicio: 1, fin: 2, estado: "terminada", actualizado } });

  beforeAll(async () => {
    sql = conectar(url!);
    await sql.unsafe("drop schema public cascade; create schema public;");
    await migrar(sql);
    await migrar(sql); // idempotente
    app = crearApp(sql, config);
  });
  afterAll(async () => { await sql?.end(); });

  it("sin identidad no deja pasar, salvo la salud", async () => {
    expect((await app.request("/api/salud")).status).toBe(200);
    expect((await app.request("/api/yo")).status).toBe(401);
  });

  it("volver a entrar lleva a la pantalla de antes, solo dentro de la app", async () => {
    expect((await app.request("/api/entrar")).status).toBe(401);
    const destino = async (volver?: string) =>
      (await pedir("ana@x.es", volver === undefined ? "/api/entrar" : `/api/entrar?volver=${encodeURIComponent(volver)}`)).headers.get("location");
    expect(await destino()).toBe("/");
    expect(await destino("/comida?dia=2026-12-21")).toBe("/comida?dia=2026-12-21");
    for (const mala of ["https://otra.es/", "//otra.es/", "/\\otra.es", "/api/entrar", "comida"]) expect(await destino(mala)).toBe("/");
  });

  it("une la cuenta al perfil del móvil una sola vez", async () => {
    expect(await json(pedir("ana@x.es", "/api/yo"))).toEqual({ email: "ana@x.es", propia: true, perfil: null });
    expect((await pedir("ana@x.es", "/api/sync/bajar")).status).toBe(403);
    expect(await json(pedir("Ana@X.es", "/api/yo", { perfilId: ANA, nombre: " Ana " }))).toEqual({ perfilId: ANA, nombre: "Ana" });
    // Otro móvil de Ana con otro perfil local: se le devuelve el de la cuenta.
    expect(await json(pedir("ana@x.es", "/api/yo", { perfilId: "otro", nombre: "Ana" }))).toEqual({ perfilId: ANA, nombre: "Ana" });
    // Nadie más puede quedarse con el perfil de Ana.
    expect((await pedir("intruso@x.es", "/api/yo", { perfilId: ANA, nombre: "Ana" })).status).toBe(409);
    expect((await pedir("luis@x.es", "/api/yo", { perfilId: LUIS, nombre: "Luis" })).status).toBe(200);
  });

  it("sube y baja con «gana la última escritura» por registro", async () => {
    const r1 = await json<{ aplicados: number }>(pedir("ana@x.es", "/api/sync/subir", { registros: [sesion("s1", ANA, 10), sesion("s2", ANA, 10)] }));
    expect(r1.aplicados).toBe(2);
    // Un cambio más antiguo no pisa al nuevo; uno más nuevo sí.
    await pedir("ana@x.es", "/api/sync/subir", { registros: [sesion("s1", ANA, 5, "viejo"), sesion("s2", ANA, 20, "nuevo")] });
    const b = await json<RespuestaBajada>(pedir("ana@x.es", "/api/sync/bajar?desde=0"));
    const porId = Object.fromEntries(b.registros.map((r) => [r.id, r.datos.nombre]));
    expect(porId).toEqual({ s1: "Entreno", s2: "nuevo" });
    // Desde el cursor no vuelve a llegar nada.
    expect((await json<RespuestaBajada>(pedir("ana@x.es", `/api/sync/bajar?desde=${b.hasta}`))).registros).toEqual([]);
  });

  it("cada perfil solo escribe y lee lo suyo", async () => {
    expect((await pedir("luis@x.es", "/api/sync/subir", { registros: [sesion("s9", ANA, 99)] })).status).toBe(403);
    // Mismo id que una sesión de Ana: va a la partición de Luis y no toca la de Ana.
    await pedir("luis@x.es", "/api/sync/subir", { registros: [sesion("s1", LUIS, 99, "de Luis")] });
    const ana = await json<RespuestaBajada>(pedir("ana@x.es", "/api/sync/bajar?desde=0"));
    expect(ana.registros.find((r) => r.id === "s1")?.datos.nombre).toBe("Entreno");
    const luis = await json<RespuestaBajada>(pedir("luis@x.es", "/api/sync/bajar?desde=0"));
    expect(luis.registros.map((r) => r.id)).toEqual(["s1"]);
  });

  it("rechaza registros mal formados", async () => {
    const malos = [{ tabla: "meta", id: "x", actualizado: 1, datos: { clave: "x" } }, { tabla: "sesiones", id: "a", actualizado: 1, datos: { id: "b", perfilId: ANA } }];
    for (const m of malos) expect((await pedir("ana@x.es", "/api/sync/subir", { registros: [m] })).status).toBe(400);
  });

  it("el nombre del perfil actualiza el directorio", async () => {
    await pedir("luis@x.es", "/api/sync/subir", { registros: [{ tabla: "perfiles", id: LUIS, actualizado: 100, datos: { id: LUIS, nombre: "Luis M.", creado: 1, actualizado: 100 } }] });
    expect(await json(pedir("ana@x.es", "/api/personas"))).toEqual([{ perfilId: LUIS, nombre: "Luis M." }]);
  });

  it("entrega a la pareja una sola vez y entra en su historial al aceptarla", async () => {
    const parte: RegistroSync[] = [sesion("p1", LUIS, 200, "En pareja"), { tabla: "series", id: "x1", actualizado: 200, datos: { id: "x1", sesionId: "p1", kg: 40, reps: 10 } }];
    expect(await json(pedir("ana@x.es", "/api/entregas", { id: "p1", para: LUIS, registros: parte }))).toEqual({ nueva: true });
    expect(await json(pedir("ana@x.es", "/api/entregas", { id: "p1", para: LUIS, registros: parte }))).toEqual({ nueva: false });
    // No se puede entregar algo que no es del destinatario.
    expect((await pedir("ana@x.es", "/api/entregas", { id: "p2", para: LUIS, registros: [sesion("p2", ANA, 1)] })).status).toBe(403);
    const pendientes = await json<{ id: string; de: { nombre: string } }[]>(pedir("luis@x.es", "/api/entregas"));
    expect(pendientes.map((p) => [p.id, p.de.nombre])).toEqual([["p1", "Ana"]]);
    expect((await pedir("ana@x.es", "/api/entregas/p1/aceptar", {})).status).toBe(404); // solo el destinatario
    expect((await pedir("luis@x.es", "/api/entregas/p1/aceptar", {})).status).toBe(200);
    expect((await pedir("luis@x.es", "/api/entregas/p1/aceptar", {})).status).toBe(404);
    const luis = await json<RespuestaBajada>(pedir("luis@x.es", "/api/sync/bajar?desde=0"));
    expect(luis.registros.map((r) => r.id).sort()).toEqual(["p1", "s1", "x1", LUIS].sort());
    expect(await json(pedir("luis@x.es", "/api/entregas"))).toEqual([]);
  });

  it("rechazar no toca el historial", async () => {
    await pedir("luis@x.es", "/api/entregas", { id: "q1", para: ANA, registros: [sesion("q1", ANA, 300)] });
    expect((await pedir("ana@x.es", "/api/entregas/q1/rechazar", {})).status).toBe(200);
    const ana = await json<RespuestaBajada>(pedir("ana@x.es", "/api/sync/bajar?desde=0"));
    expect(ana.registros.some((r) => r.id === "q1")).toBe(false);
  });

  describe("lo que ve quien entrena contigo", () => {
    const EVA2 = "00000000-0000-7000-8000-0000000000e2";
    const ver = (email: string, de: string) => json<HistorialCompartido | null>(pedir(email, `/api/pareja/${de}`));
    const bloque = (id: string, sesionId: string): RegistroSync =>
      ({ tabla: "bloques", id, actualizado: 1, datos: { id, sesionId, perfilId: LUIS, ejercicioId: "f-0025", orden: 0, nota: "privada" } });
    const serie = (id: string, bloqueId: string, x: Record<string, unknown> = {}): RegistroSync =>
      ({ tabla: "series", id, actualizado: 1, datos: { id, bloqueId, sesionId: "d1", orden: 0, tipo: "normal", kg: 50, reps: 5, hecha: 1, nota: "privada", ...x } });

    beforeAll(async () => {
      await sql.unsafe("drop schema if exists nutricion cascade");
      await pedir("eva2@x.es", "/api/yo", { perfilId: EVA2, nombre: "Eva" });
      const activa = sesion("d2", LUIS, 1), borrada = sesion("d3", LUIS, 1);
      activa.datos.estado = "activa";
      borrada.datos.borrado = 1;
      expect((await pedir("luis@x.es", "/api/sync/subir", { registros: [sesion("d1", LUIS, 1), activa, borrada,
        bloque("b1", "d1"), bloque("b2", "d2"), bloque("b3", "d3"),
        serie("x-2", "b1", { orden: 1, reps: 4 }), serie("x-1", "b1"), serie("x-3", "b1", { hecha: 0 }), serie("x-4", "b1", { borrado: 1 }), serie("x-5", "b2"), serie("x-6", "b3"),
        { tabla: "ajustes", id: LUIS, actualizado: 1, datos: { perfilId: LUIS, pesoCorporal: 80, pctPesoCorporal: 0.6, cuerpo: "female", actualizado: 1 } }] })).status).toBe(200);
    });
    afterAll(async () => { await sql.unsafe("drop schema if exists nutricion cascade"); });

    it("nada si no tienen un entreno en pareja aceptado, aunque esté pendiente o rechazado", async () => {
      expect(await ver("eva2@x.es", LUIS)).toBeNull();
      await pedir("eva2@x.es", "/api/entregas", { id: "e1", para: LUIS, registros: [sesion("e1", LUIS, 1)] });
      expect(await ver("eva2@x.es", LUIS)).toBeNull();
      expect(await ver("luis@x.es", EVA2)).toBeNull();
      await pedir("luis@x.es", "/api/entregas/e1/rechazar", {});
      expect(await ver("eva2@x.es", LUIS)).toBeNull();
      expect(await ver("eva2@x.es", "no-existe")).toBeNull();
      expect((await pedir("nadie@x.es", `/api/pareja/${LUIS}`)).status).toBe(403);
    });

    it("con uno aceptado, sus series hechas, sin notas, en los dos sentidos", async () => {
      const luis = (await ver("ana@x.es", LUIS))!;
      expect(luis).toMatchObject({ pesoCorporal: 80, pctPesoCorporal: 0.6, sexo: "female" });
      expect(luis.sesiones).toEqual(expect.arrayContaining(["d1", "d2", "d3", "p1"])); // también la borrada: manda sobre la copia del móvil
      expect(luis.bloques.map((b) => [b.sesionId, b.ejercicioId, b.fecha, b.series.map((s) => s.reps)])).toEqual([["d1", "f-0025", 1, [5, 4]]]);
      expect(JSON.stringify(luis)).not.toContain("privada");
      expect((await ver("luis@x.es", ANA))!.sesiones).toContain("s1");
    });

    it("el peso y el sexo son los de nutrición si los hay", async () => {
      await sql.unsafe(`create schema nutricion;
        create table nutricion.users (id uuid primary key, email text not null unique, nutrition_profile json);
        create table nutricion.weight_entries (user_id uuid not null, measured_on date not null, weight_kg numeric(8,3) not null);
        insert into nutricion.users values ('22222222-2222-4222-8222-222222222222', 'Luis@x.es', '{"equation":"male"}');`);
      expect(await ver("ana@x.es", LUIS)).toMatchObject({ pesoCorporal: 80, sexo: "male" }); // con cuenta y sin pesadas, el del gym
      await sql.unsafe(`insert into nutricion.weight_entries values ('22222222-2222-4222-8222-222222222222', '2026-12-20', 78.5), ('22222222-2222-4222-8222-222222222222', '2026-12-02', 82)`);
      expect(await ver("ana@x.es", LUIS)).toMatchObject({ pesoCorporal: 78.5, sexo: "male" });
    });
  });

  it("sube y baja trazados del cardio en lotes que no pasan de BYTES_LOTE", async () => {
    const EVA = "00000000-0000-7000-8000-00000000000e";
    expect((await pedir("eva@x.es", "/api/yo", { perfilId: EVA, nombre: "Eva" })).status).toBe(200);
    const trazado = (id: string, relleno: number): RegistroSync => ({
      tabla: "trazados", id, actualizado: 30,
      datos: { id, perfilId: EVA, actualizado: 30, puntos: { v: 1, n: 0, t: "", lat: "?".repeat(relleno), lon: "", ele: null, huecos: [] } },
    });
    const grandes = Array.from({ length: 7 }, (_, i) => trazado(`t${i}`, 950_000));
    expect((await pedir("eva@x.es", "/api/sync/subir", { registros: grandes.slice(0, 4) })).status).toBe(200);
    expect((await pedir("eva@x.es", "/api/sync/subir", { registros: grandes.slice(4) })).status).toBe(200);
    expect((await pedir("eva@x.es", "/api/sync/subir", { registros: [trazado("enorme", 1_000_001)] })).status).toBe(400);
    const vistos: string[] = [];
    let desde = 0, vueltas = 0;
    for (;;) {
      const b = await json<RespuestaBajada>(pedir("eva@x.es", `/api/sync/bajar?desde=${desde}`));
      expect(JSON.stringify(b.registros).length).toBeLessThan(BYTES_LOTE + 50_000);
      vistos.push(...b.registros.filter((r) => r.tabla === "trazados").map((r) => r.id));
      desde = b.hasta;
      vueltas++;
      if (!b.mas) break;
    }
    expect(vistos).toEqual(grandes.map((r) => r.id));
    expect(vueltas).toBe(2);
  });

  describe("Salud del iPhone (HealthySync)", () => {
    const enviar = (token: string | null, cuerpo: unknown, dispositivo = "iphone-1") => app.request("/api/apple-health/sync", {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": dispositivo, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(cuerpo),
    });
    const pasos = (id: string, valor: number, hora = "09") => ({
      id, type: "step_count", value: valor, unit: "count", start_at: `2026-12-12T${hora}:00:00.000Z`, end_at: `2026-12-12T${hora}:10:00.000Z`,
      source_name: "iPhone", metadata: {},
    });
    const lote = (metrics: unknown[], deletions: unknown[] = [], device_id = "iphone-1") =>
      ({ device_id, export_id: "e", generated_at: "2026-12-12T10:00:00Z", timezone: "Europe/Madrid", schema_version: 2, metrics, workouts: [], deletions });
    const dia = `desde=${Date.parse("2026-12-12T00:00:00Z")}&hasta=${Date.parse("2026-12-13T00:00:00Z")}`;
    let token = "";

    it("sin token o con uno que no existe, 401", async () => {
      expect((await enviar(null, lote([]))).status).toBe(401);
      expect((await enviar("opengains_falso", lote([]))).status).toBe(401);
      expect(await json(pedir("ana@x.es", "/api/iphone"))).toEqual({ conectado: false, creado: null, ultimoEnvio: null, tipos: [] });
    });

    it("conecta con un token propio y la prueba de la app (lote vacío) pasa", async () => {
      token = (await json<{ token: string }>(pedir("ana@x.es", "/api/iphone/token", {}))).token;
      expect(token).toMatch(/^opengains_[\w-]{32}$/);
      expect(await json(enviar(token, lote([])))).toEqual({ ok: true, received: 0, duplicates: 0, deleted: 0 });
      const c = await json<ConexionSalud>(pedir("ana@x.es", "/api/iphone"));
      expect(c.conectado).toBe(true);
      expect(c.ultimoEnvio).toBeGreaterThan(0);
      // La base solo guarda el hash.
      expect((await sql`select 1 from salud_tokens where hash = ${token}`).length).toBe(0);
    });

    it("guarda pasos, cuenta los reintentos como duplicados y aplica los borrados", async () => {
      expect(await json(enviar(token, lote([pasos("healthkit:A", 800), pasos("healthkit:B", 300, "10"), { ...pasos("pulso", 70), type: "heart_rate", unit: "count/min" }]))))
        .toEqual({ ok: true, received: 2, duplicates: 0, deleted: 0 });
      expect(await json(enviar(token, lote([pasos("healthkit:A", 810)])))).toEqual({ ok: true, received: 0, duplicates: 1, deleted: 0 });
      // El mismo dato desde otro iPhone de Ana (Salud por iCloud) se lee una sola vez.
      await enviar(token, lote([pasos("healthkit:A", 810)], [], "iphone-2"), "iphone-2");
      let m = await json<RespuestaMuestras>(pedir("ana@x.es", `/api/iphone/muestras?${dia}`));
      expect(m.muestras.map((x) => [x.tipo, x.valor])).toEqual([["pasos", 810], ["pasos", 300]]);
      expect(await json(enviar(token, lote([], [{ id: "healthkit:B", kind: "metric" }])))).toEqual({ ok: true, received: 0, duplicates: 0, deleted: 1 });
      m = await json<RespuestaMuestras>(pedir("ana@x.es", `/api/iphone/muestras?${dia}`));
      expect(m.muestras.map((x) => x.valor)).toEqual([810]);
      // Los totales del día se rehacen con cada envío: la muestra de los dos iPhone cuenta una vez y la borrada ya no.
      expect(await json<RespuestaDias>(pedir("ana@x.es", "/api/iphone/dias?desde=2026-12-12&hasta=2026-12-12")))
        .toEqual({ dias: [{ dia: "2026-12-12", pasos: 810, metros: 0, pisos: null }] });
    });

    it("suma los días en la zona del iPhone, con los pisos, y apunta los tipos que llegan", async () => {
      // 02:00 UTC del 11 son las 21:00 del 10 en Nueva York (en días pasados: la API rechaza lo que viene del futuro).
      const noche = { start_at: "2026-12-11T02:00:00.000Z", end_at: "2026-12-11T02:10:00.000Z" };
      const r = await json(enviar(token, { ...lote([
        { ...pasos("ny:pasos", 500), ...noche },
        { ...pasos("ny:pisos", 3), ...noche, type: "HKQuantityTypeIdentifierFlightsClimbed" },
      ]), timezone: "America/New_York" }));
      expect(r).toEqual({ ok: true, received: 2, duplicates: 0, deleted: 0 });
      expect(await json<RespuestaDias>(pedir("ana@x.es", "/api/iphone/dias?desde=2026-12-10&hasta=2026-12-11")))
        .toEqual({ dias: [{ dia: "2026-12-10", pasos: 500, metros: 0, pisos: 3 }] });
      const c = await json<ConexionSalud>(pedir("ana@x.es", "/api/iphone"));
      expect(c.tipos).toEqual(expect.arrayContaining([
        { tipo: "step_count", unidad: "count", guardado: true, veces: 5 },
        { tipo: "heart_rate", unidad: "count/min", guardado: false, veces: 1 },
        { tipo: "HKQuantityTypeIdentifierFlightsClimbed", unidad: "count", guardado: true, veces: 1 },
      ]));
      expect(c.tipos[0]!.tipo).toBe("step_count"); // de más a menos veces
    });

    it("los días se piden con fechas y un periodo de un año como mucho", async () => {
      for (const q of ["desde=2026-12-14&hasta=2026-12-13", "desde=2025-01-01&hasta=2026-12-31", "desde=ayer&hasta=hoy", ""]) {
        expect((await pedir("ana@x.es", `/api/iphone/dias?${q}`)).status).toBe(400);
      }
      expect((await json<RespuestaDias>(pedir("luis@x.es", "/api/iphone/dias?desde=2026-12-01&hasta=2026-12-31"))).dias).toEqual([]);
    });

    it("al arrancar rellena los días de las muestras que llegaron antes de la migración", async () => {
      await sql`insert into salud_muestras (perfil_id, dispositivo, id, tipo, valor, inicio, fin, fuente, diario)
        values ('perfil-antiguo', 'iphone', 'v1', 'pasos', 4321, ${Date.parse("2026-11-02T10:00:00Z")}, ${Date.parse("2026-11-02T10:30:00Z")}, 'iPhone', false)`;
      await rellenarDiasSalud(sql);
      await rellenarDiasSalud(sql); // la segunda vez no hace nada
      expect(await sql`select dia, pasos, pisos from salud_dias where perfil_id = 'perfil-antiguo'`).toEqual([{ dia: "2026-11-02", pasos: 4321, pisos: null }]);
    });

    it("los datos son de quien tiene el token y nadie más los lee", async () => {
      expect((await json<RespuestaMuestras>(pedir("luis@x.es", `/api/iphone/muestras?${dia}`))).muestras).toEqual([]);
      expect((await pedir("ana@x.es", "/api/iphone/muestras?desde=0&hasta=99999999999")).status).toBe(400);
      expect((await enviar(token, { metrics: "x", device_id: "a" })).status).toBe(400);
    });

    describe("báscula", () => {
      const UID = "11111111-1111-4111-8111-111111111111";
      const bascula = (id: string, tipo: "body_mass" | "body_fat_percentage", valor: number, cuando: string) =>
        ({ id, type: tipo, value: valor, unit: tipo === "body_mass" ? "kg" : "percent", start_at: cuando, end_at: cuando, source_name: "Beurer", metadata: {} });
      const medidas = async () => (await sql`select measured_on::text as dia, weight_kg::float8 as kg, body_fat_pct::float8 as grasa, muscle_pct::float8 as musculo, source
        from nutricion.weight_entries where user_id = ${UID} order by measured_on`).map((x) => ({ ...x }));

      it("sin nutrición en la base, las guarda igual y no las mezcla con los pasos", async () => {
        expect(await json(enviar(token, lote([bascula("b:p0", "body_mass", 70.4, "2026-12-08T07:00:00Z")])))).toEqual({ ok: true, received: 1, duplicates: 0, deleted: 0 });
        expect(await sql`select tipo from salud_muestras where id = 'b:p0'`).toEqual([{ tipo: "peso" }]);
        expect(await json<RespuestaDias>(pedir("ana@x.es", "/api/iphone/dias?desde=2026-12-08&hasta=2026-12-08"))).toEqual({ dias: [] });
      });

      it("al arrancar pasa las que esperaban y cada envío actualiza su día", async () => {
        // Lo que la API usa del esquema de nutrición (sus migraciones están en apps/nutricion).
        await sql.unsafe(`drop schema if exists nutricion cascade; create schema nutricion;
          create table nutricion.users (id uuid primary key, email text not null unique);
          create table nutricion.weight_entries (id uuid primary key, user_id uuid not null references nutricion.users, measured_on date not null,
            weight_kg numeric(8,3) not null, body_fat_pct numeric(5,2), muscle_pct numeric(5,2), source varchar(16), unique (user_id, measured_on));`);
        await repasarPesadas(sql); // sin cuenta en nutrición no falla
        await sql`insert into nutricion.users values (${UID}, 'ana@x.es')`;
        await sql`insert into nutricion.weight_entries values (gen_random_uuid(), ${UID}, '2026-12-10', 71, 25, 38, null), (gen_random_uuid(), ${UID}, '2026-12-02', 72, null, null, null)`;
        await repasarPesadas(sql);
        await repasarPesadas(sql); // repetirlo no cambia nada
        expect(await medidas()).toEqual([
          { dia: "2026-12-02", kg: 72, grasa: null, musculo: null, source: null },
          { dia: "2026-12-08", kg: 70.4, grasa: null, musculo: null, source: "health" },
          { dia: "2026-12-10", kg: 71, grasa: 25, musculo: 38, source: null },
        ]);
        // Llega la del día escrito a mano: manda Salud en peso y grasa, y lo añadido a mano se queda.
        await enviar(token, lote([bascula("b:p1", "body_mass", 70.126, "2026-12-10T07:00:00Z"), bascula("b:g1", "body_fat_percentage", 24.2, "2026-12-10T07:00:00Z"),
          bascula("b:p2", "body_mass", 71.3, "2026-12-10T20:00:00Z")]));
        expect((await medidas())[2]).toEqual({ dia: "2026-12-10", kg: 70.13, grasa: 24.2, musculo: 38, source: "health" });
      });

      it("la grasa puede llegar en otro envío, y reenviar no cambia lo añadido a mano", async () => {
        await sql`update nutricion.weight_entries set muscle_pct = 39 where measured_on = '2026-12-08'`;
        await enviar(token, lote([bascula("b:g0", "body_fat_percentage", 0.251, "2026-12-08T07:00:00Z")]));
        await enviar(token, lote([bascula("b:p0", "body_mass", 70.4, "2026-12-08T07:00:00Z")]));
        expect((await medidas())[1]).toEqual({ dia: "2026-12-08", kg: 70.4, grasa: 25.1, musculo: 39, source: "health" });
      });

      it("al borrar en Salud cuenta la siguiente del día, y sin ninguna se va la medida, pero no las escritas a mano", async () => {
        await enviar(token, lote([], [{ id: "b:p1", kind: "metric" }, { id: "b:g1", kind: "metric" }]));
        expect((await medidas())[2]).toEqual({ dia: "2026-12-10", kg: 71.3, grasa: null, musculo: 38, source: "health" });
        await enviar(token, lote([], [{ id: "b:p2", kind: "metric" }, { id: "b:p0", kind: "metric" }]));
        expect(await medidas()).toEqual([{ dia: "2026-12-02", kg: 72, grasa: null, musculo: null, source: null }]);
      });
    });

    it("un token nuevo invalida el anterior; desconectar con borrar quita las muestras", async () => {
      const otro = (await json<{ token: string }>(pedir("ana@x.es", "/api/iphone/token", {}))).token;
      expect((await enviar(token, lote([]))).status).toBe(401);
      expect((await enviar(otro, lote([]))).status).toBe(200);
      expect((await pedir("ana@x.es", "/api/iphone/desconectar", { borrar: true })).status).toBe(200);
      expect((await enviar(otro, lote([]))).status).toBe(401);
      expect((await json<RespuestaMuestras>(pedir("ana@x.es", `/api/iphone/muestras?${dia}`))).muestras).toEqual([]);
      expect((await json<RespuestaDias>(pedir("ana@x.es", "/api/iphone/dias?desde=2026-12-01&hasta=2026-12-31"))).dias).toEqual([]);
      expect((await json<ConexionSalud>(pedir("ana@x.es", "/api/iphone"))).tipos).toEqual([]);
    });
  });

  describe("recordatorio para pesarse", () => {
    const SUB = { endpoint: "https://push.example/abc", keys: { p256dh: "BClave_publica-1", auth: "secreto" } };
    const con = (vapid: Config["vapid"]) => crearApp(sql, { ...config, vapid });
    const pedirA = (a: ReturnType<typeof crearApp>, email: string, ruta: string, cuerpo?: unknown) => a.request(ruta, {
      method: cuerpo === undefined ? "GET" : "POST",
      headers: { "x-opengains-email": email, "content-type": "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });

    it("por defecto, el lunes a las 8:00 y apagado; la clave pública solo con VAPID", async () => {
      expect(await json<EstadoAvisos>(pedir("ana@x.es", "/api/avisos"))).toEqual({ recordatorio: { activo: false, dia: 1, hora: "08:00" }, clavePublica: null });
      const conClaves = con({ publica: "BPublica", privada: "privada", asunto: "mailto:pruebas@ejemplo.es" });
      expect((await json<EstadoAvisos>(pedirA(conClaves, "ana@x.es", "/api/avisos"))).clavePublica).toBe("BPublica");
      expect((await pedir("nadie@x.es", "/api/avisos")).status).toBe(403);
    });

    it("guarda el día, la hora y la zona, y rechaza lo que no vale", async () => {
      const r = await pedir("ana@x.es", "/api/avisos", { activo: true, dia: 0, hora: "21:30", zona: "Europe/Madrid" });
      expect(r.status).toBe(200);
      expect((await json<EstadoAvisos>(pedir("ana@x.es", "/api/avisos"))).recordatorio).toEqual({ activo: true, dia: 0, hora: "21:30" });
      const [f] = await sql<{ proximo: string }[]>`select proximo from avisos where perfil_id = ${ANA}`;
      expect(Number(f!.proximo)).toBe(proximoAviso({ dia: 0, hora: "21:30" }, Number(f!.proximo) - 1));
      for (const malo of [{ activo: true, dia: 7, hora: "08:00", zona: "Europe/Madrid" }, { activo: true, dia: 1, hora: "8:00", zona: "Europe/Madrid" },
        { activo: true, dia: 1, hora: "24:00", zona: "Europe/Madrid" }, { activo: true, dia: 1, hora: "08:00", zona: "Marte/Olympus" }, { activo: "sí", dia: 1, hora: "08:00", zona: "Europe/Madrid" }]) {
        expect((await pedir("ana@x.es", "/api/avisos", malo)).status).toBe(400);
      }
      await pedir("ana@x.es", "/api/avisos", { activo: false, dia: 0, hora: "21:30", zona: "Europe/Madrid" });
      expect((await sql`select proximo from avisos where perfil_id = ${ANA}`)[0]!.proximo).toBeNull();
    });

    it("suscripciones de cada móvil: se guardan, pasan a otra cuenta y se borran", async () => {
      expect((await pedir("ana@x.es", "/api/avisos/suscripcion", SUB)).status).toBe(200);
      expect((await pedir("ana@x.es", "/api/avisos/suscripcion", SUB)).status).toBe(200); // reintentar no duplica
      expect((await pedir("ana@x.es", "/api/avisos/suscripcion", { ...SUB, endpoint: "http://push.example/x" })).status).toBe(400);
      expect((await pedir("ana@x.es", "/api/avisos/suscripcion", { endpoint: SUB.endpoint, keys: { p256dh: "a b" } })).status).toBe(400);
      expect(await sql`select perfil_id from suscripciones_push`).toEqual([{ perfil_id: ANA }]);
      // Luis no puede borrar la de Ana
      await pedir("luis@x.es", "/api/avisos/suscripcion/borrar", { endpoint: SUB.endpoint });
      expect((await sql`select 1 from suscripciones_push`).length).toBe(1);
      await pedir("luis@x.es", "/api/avisos/suscripcion", SUB);
      expect(await sql`select perfil_id from suscripciones_push`).toEqual([{ perfil_id: LUIS }]);
      await pedir("luis@x.es", "/api/avisos/suscripcion/borrar", { endpoint: SUB.endpoint });
      expect((await sql`select 1 from suscripciones_push`).length).toBe(0);
    });

    it("no avisa a quien ya se ha pesado ese día, y lo deja para la semana siguiente", async () => {
      await pedir("ana@x.es", "/api/avisos", { activo: true, dia: 1, hora: "08:00", zona: "Europe/Madrid" });
      await pedir("ana@x.es", "/api/avisos/suscripcion", SUB);
      const lunes = Date.parse("2026-12-14T07:00:00Z");
      await sql`update avisos set proximo = ${lunes} where perfil_id = ${ANA}`;
      await sql`insert into nutricion.weight_entries (id, user_id, measured_on, weight_kg) select gen_random_uuid(), id, '2026-12-14', 70 from nutricion.users`;
      expect(await enviarPendientes(sql, async () => 201, lunes + 30_000)).toEqual({ enviados: 0, caducados: 0 });
      expect(Number((await sql`select proximo from avisos where perfil_id = ${ANA}`)[0]!.proximo)).toBe(Date.parse("2026-12-21T07:00:00Z"));
    });

    it("el programador manda a su hora, una vez, a todos los móviles, y borra las suscripciones muertas", async () => {
      await pedir("ana@x.es", "/api/avisos", { activo: true, dia: 1, hora: "08:00", zona: "Europe/Madrid" });
      await pedir("ana@x.es", "/api/avisos/suscripcion", SUB);
      await pedir("ana@x.es", "/api/avisos/suscripcion", { ...SUB, endpoint: "https://push.example/muerta" });
      const lunes = Date.parse("2026-12-21T07:00:00Z"); // lunes a las 8:00 de Madrid
      await sql`update avisos set proximo = ${lunes} where perfil_id = ${ANA}`;
      const enviados: { endpoint: string; cuerpo: unknown }[] = [];
      const enviar = async (s: { endpoint: string }, cuerpo: string) => {
        enviados.push({ endpoint: s.endpoint, cuerpo: JSON.parse(cuerpo) });
        return s.endpoint.endsWith("muerta") ? 410 : 201;
      };
      expect(await enviarPendientes(sql, enviar, lunes - 60_000)).toEqual({ enviados: 0, caducados: 0 });
      expect(await enviarPendientes(sql, enviar, lunes + 30_000)).toEqual({ enviados: 1, caducados: 0 });
      expect(enviados.map((e) => e.endpoint).sort()).toEqual(["https://push.example/abc", "https://push.example/muerta"]);
      expect(enviados[0]!.cuerpo).toEqual(AVISO_PESARSE);
      expect(await sql`select endpoint from suscripciones_push where perfil_id = ${ANA}`).toEqual([{ endpoint: SUB.endpoint }]);
      const [f] = await sql<{ proximo: string; ultimo: string }[]>`select proximo, ultimo from avisos where perfil_id = ${ANA}`;
      expect(new Date(Number(f!.proximo)).toISOString()).toBe("2026-12-28T07:00:00.000Z");
      expect(Number(f!.ultimo)).toBe(lunes + 30_000);
      // La vuelta siguiente ya no manda nada
      expect(await enviarPendientes(sql, enviar, lunes + 90_000)).toEqual({ enviados: 0, caducados: 0 });
    });

    it("con la API parada más de 6 horas, el aviso se salta y se espera a la semana siguiente", async () => {
      const lunes = Date.parse("2026-12-28T07:00:00Z");
      const enviados: string[] = [];
      expect(await enviarPendientes(sql, async (s) => { enviados.push(s.endpoint); return 201; }, lunes + 7 * 3_600_000)).toEqual({ enviados: 0, caducados: 1 });
      expect(enviados).toEqual([]);
      const [f] = await sql<{ proximo: string }[]>`select proximo from avisos where perfil_id = ${ANA}`;
      expect(new Date(Number(f!.proximo)).toISOString()).toBe("2027-01-04T07:00:00.000Z");
    });
  });
});
