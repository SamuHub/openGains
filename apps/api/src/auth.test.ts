import { Hono } from "hono";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { autenticacion, type Entorno } from "./auth";
import { leerConfig } from "./config";
import type { Sql } from "./db";

const dominio = "equipo.example";
const audiencia = "aplicacion-de-prueba";
const cabeceraEmail = { "X-OpenGains-Email": "cabecera@example.org" };
const emailReserva = "reserva@example.org";
// Con Access no se consulta la base; sin cookie, tampoco.
const sinBase = (() => { throw new Error("no debería consultar la base"); }) as unknown as Sql;

function crearApp() {
  const app = new Hono<Entorno>();
  app.use("*", autenticacion(leerConfig(), sinBase));
  app.get("/", (c) => c.text(c.get("email")));
  return app;
}

beforeEach(() => {
  vi.stubEnv("ENVIRONMENT", undefined);
  vi.stubEnv("DATABASE_URL", "postgres://localhost/pruebas");
  vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", dominio);
  vi.stubEnv("CF_ACCESS_AUD", audiencia);
  vi.stubEnv("AUTH_DEV_EMAIL", emailReserva);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Configuración de la identidad", () => {
  it.each(["CF_ACCESS_TEAM_DOMAIN", "CF_ACCESS_AUD"])("Access a medias, sin %s, no arranca", (variable) => {
    vi.stubEnv(variable, undefined);
    expect(leerConfig).toThrow("hacen falta CF_ACCESS_TEAM_DOMAIN y CF_ACCESS_AUD, las dos");
  });

  it("sin Access arranca con las cuentas propias, y sin cookie no deja pasar", async () => {
    vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", undefined);
    vi.stubEnv("CF_ACCESS_AUD", undefined);
    expect(leerConfig().accessEquipo).toBe("");
    expect((await crearApp().request("/", { headers: cabeceraEmail })).status).toBe(401);
  });

  it.each(["opengains.example.org", "https://opengains.example.org/", "ftp://x"])("rechaza ORIGEN «%s»", (valor) => {
    vi.stubEnv("ORIGEN", valor);
    expect(leerConfig).toThrow("ORIGEN debe ser como");
  });

  it.each(["prod", ""])("rechaza el valor de ENVIRONMENT «%s»", (valor) => {
    vi.stubEnv("ENVIRONMENT", valor);
    expect(leerConfig).toThrow("ENVIRONMENT debe ser production, development o test.");
  });

  it("sin ENVIRONMENT usa producción e ignora las dos identidades de desarrollo", async () => {
    expect(leerConfig().entorno).toBe("production");
    const app = crearApp();
    expect((await app.request("/", { headers: cabeceraEmail })).status).toBe(401);
    expect((await app.request("/")).status).toBe(401);
  });
});

describe("Identidad de desarrollo", () => {
  it.each(["development", "test"])("en %s usa la cabecera y, si falta, el email de reserva", async (entorno) => {
    vi.stubEnv("ENVIRONMENT", entorno);
    const app = crearApp();
    const conCabecera = await app.request("/", { headers: cabeceraEmail });
    expect(conCabecera.status).toBe(200);
    expect(await conCabecera.text()).toBe(cabeceraEmail["X-OpenGains-Email"]);
    const sinCabecera = await app.request("/");
    expect(sinCabecera.status).toBe(200);
    expect(await sinCabecera.text()).toBe(emailReserva);
  });

  it("con token y sin Access configurado devuelve 401", async () => {
    vi.stubEnv("ENVIRONMENT", "development");
    vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", undefined);
    vi.stubEnv("CF_ACCESS_AUD", undefined);
    const headers = { ...cabeceraEmail, "Cf-Access-Jwt-Assertion": "token" };
    expect((await crearApp().request("/", { headers })).status).toBe(401);
  });

  it("rechaza también una cabecera de token vacía", async () => {
    vi.stubEnv("ENVIRONMENT", "development");
    const headers = { ...cabeceraEmail, "Cf-Access-Jwt-Assertion": "" };
    expect((await crearApp().request("/", { headers })).status).toBe(401);
  });
});

describe("Tokens de Access", () => {
  let equipo: Awaited<ReturnType<typeof generateKeyPair>>;
  let otraClave: Awaited<ReturnType<typeof generateKeyPair>>;

  beforeAll(async () => {
    [equipo, otraClave] = await Promise.all([generateKeyPair("RS256"), generateKeyPair("RS256")]);
  });

  beforeEach(async () => {
    vi.stubEnv("ENVIRONMENT", "development");
    const clavePublica = await exportJWK(equipo.publicKey);
    vi.stubGlobal("fetch", async () => Response.json({ keys: [clavePublica] }));
  });

  function tokenDeEquipo() {
    return new SignJWT({ email: "Ana@Example.ORG" })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(`https://${dominio}`)
      .setAudience(audiencia);
  }

  function pedirConToken(token: string) {
    return crearApp().request("/", { headers: { ...cabeceraEmail, "Cf-Access-Jwt-Assertion": token } });
  }

  it("devuelve el email del token en minúsculas aunque llegue el email de desarrollo", async () => {
    const token = await tokenDeEquipo().setExpirationTime("5m").sign(equipo.privateKey);
    const respuesta = await pedirConToken(token);
    expect(respuesta.status).toBe(200);
    expect(await respuesta.text()).toBe("ana@example.org");
  });

  it("rechaza una firma de otra clave", async () => {
    const token = await tokenDeEquipo().setExpirationTime("5m").sign(otraClave.privateKey);
    expect((await pedirConToken(token)).status).toBe(401);
  });

  it("rechaza un token firmado sin caducidad", async () => {
    const token = await tokenDeEquipo().sign(equipo.privateKey);
    expect((await pedirConToken(token)).status).toBe(401);
  });
});
