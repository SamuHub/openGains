import { serve } from "@hono/node-server";
import { crearApp } from "./app";
import { clavesPropias, enviarConWebPush, programarAvisos } from "./avisos";
import { leerConfig } from "./config";
import { conectar, migrar } from "./db";
import { rellenarDiasSalud, repasarPesadas } from "./salud";

const config = leerConfig();
const sql = conectar(config.databaseUrl);
await migrar(sql);
await rellenarDiasSalud(sql);
await repasarPesadas(sql);
// Los navegadores solo dejan recibir avisos por https.
if (config.segura) config.vapid ??= await clavesPropias(sql, config.origen);

const servidor = serve({ fetch: crearApp(sql, config).fetch, port: config.puerto, hostname: "0.0.0.0" }, (i) => {
  console.log(`API de OpenGains en :${i.port}${config.entorno === "production" ? "" : " (desarrollo)"}`);
});

// Recordatorio para pesarse.
const pararAvisos = config.vapid ? programarAvisos(sql, enviarConWebPush(config.vapid)) : () => {};
if (!config.vapid) console.log("Sin https: la API no manda avisos");

const parar = async () => {
  pararAvisos();
  servidor.close();
  await sql.end({ timeout: 5 });
  process.exit(0);
};
process.on("SIGTERM", parar);
process.on("SIGINT", parar);
