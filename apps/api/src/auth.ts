import type { MiddlewareHandler } from "hono";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { emailDeSesion } from "./acceso";
import type { Config } from "./config";
import type { Sql } from "./db";

export type Entorno = { Variables: { email: string } };

/**
 * Quién llama. Hay dos maneras de saberlo y cada instalación usa una:
 * - las cuentas propias (acceso.ts), con la cookie de sesión: lo normal;
 * - Cloudflare Access, si está configurado: de `Cf-Access-Jwt-Assertion` se comprueban la firma, la audiencia, el emisor
 *   y la caducidad. Entonces las cuentas propias no valen, para que no haya una segunda puerta.
 *
 * Los entornos development y test admiten además `X-OpenGains-Email` o, en su defecto, `AUTH_DEV_EMAIL`.
 */
export function autenticacion(config: Config, sql: Sql): MiddlewareHandler<Entorno> {
  const claves = config.accessEquipo && config.accessAud
    ? createRemoteJWKSet(new URL(`https://${config.accessEquipo}/cdn-cgi/access/certs`))
    : null;
  return async (c, next) => {
    let email = "";
    const token = c.req.header("cf-access-jwt-assertion");
    if (token !== undefined) {
      if (!claves) return c.json({ error: "sesion" }, 401);
      try {
        const { payload } = await jwtVerify(token, claves, {
          algorithms: ["RS256"],
          audience: config.accessAud,
          issuer: `https://${config.accessEquipo}`,
          requiredClaims: ["exp"],
        });
        email = typeof payload.email === "string" ? payload.email : "";
      } catch {
        return c.json({ error: "sesion" }, 401);
      }
    } else if (config.entorno === "development" || config.entorno === "test") {
      email = c.req.header("x-opengains-email") ?? config.emailDesarrollo;
    }
    if (!email && token === undefined && !claves) email = (await emailDeSesion(sql, c)) ?? "";
    email = email.trim().toLowerCase();
    if (!email) return c.json({ error: "sesion", propia: !claves }, 401);
    c.set("email", email);
    await next();
  };
}
