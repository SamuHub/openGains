// Configuración por variables de entorno (.env con Docker).
const env = process.env;

export interface Config {
  puerto: number;
  databaseUrl: string;
  entorno: "production" | "development" | "test";
  /** Dirección pública, sin barra final: la de los enlaces de invitación. */
  origen: string;
  /** La cookie de sesión solo viaja por https. */
  segura: boolean;
  /** De qué cabecera sale la IP de la visita, para limitar los intentos de entrar. La tiene que fijar un proxy propio. */
  cabeceraIp: string;
  /** Opcional, para entrar con Cloudflare Access: dominio del equipo, p. ej. «miequipo.cloudflareaccess.com». */
  accessEquipo: string;
  /** «Application Audience (AUD) Tag» de la aplicación de Access. */
  accessAud: string;
  /** Email de reserva para desarrollo y pruebas. */
  emailDesarrollo: string;
  /** Claves VAPID de los avisos Web Push. Lo normal es no ponerlas: se crean solas (avisos.ts, clavesPropias). */
  vapid: Vapid | null;
}

export interface Vapid { publica: string; privada: string; /** «mailto:…» o «https://…», lo pide el servicio push. */ asunto: string }

export function leerConfig(): Config {
  const entorno = env.ENVIRONMENT ?? "production";
  if (entorno !== "production" && entorno !== "development" && entorno !== "test") {
    throw new Error("ENVIRONMENT debe ser production, development o test.");
  }
  const origen = (env.ORIGEN ?? "http://localhost:5173").trim();
  if (!/^https?:\/\/[^/\s]+$/.test(origen)) throw new Error("ORIGEN debe ser como https://opengains.ejemplo.com, sin barra final");
  const c: Config = {
    origen,
    segura: origen.startsWith("https://"),
    cabeceraIp: (env.CABECERA_IP ?? "").trim().toLowerCase(),
    puerto: Number(env.PORT ?? 8787),
    databaseUrl: env.DATABASE_URL ?? "",
    entorno,
    accessEquipo: (env.CF_ACCESS_TEAM_DOMAIN ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, ""),
    accessAud: (env.CF_ACCESS_AUD ?? "").trim(),
    emailDesarrollo: env.AUTH_DEV_EMAIL ?? "",
    vapid: null,
  };
  const vapid = [env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT].map((x) => (x ?? "").trim());
  if (vapid.some(Boolean)) {
    if (!vapid.every(Boolean)) throw new Error("Para los avisos hacen falta VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y VAPID_SUBJECT, las tres");
    if (!/^(mailto:|https:\/\/)/.test(vapid[2]!)) throw new Error("VAPID_SUBJECT debe empezar por mailto: o https://");
    c.vapid = { publica: vapid[0]!, privada: vapid[1]!, asunto: vapid[2]! };
  }
  if (!c.databaseUrl) throw new Error("Falta DATABASE_URL");
  // Con solo una, alguien creería que entra por Access y la puerta sería otra.
  if (!c.accessEquipo !== !c.accessAud) throw new Error("Para entrar con Cloudflare Access hacen falta CF_ACCESS_TEAM_DOMAIN y CF_ACCESS_AUD, las dos");
  return c;
}
