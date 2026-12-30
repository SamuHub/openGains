import { type EstadoAvisos, NOMBRE_DIA, RECORDATORIO_POR_DEFECTO, type Recordatorio } from "@opengains/core";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { clienteConsultas } from "../servicios/consultas";
import { api, useSync } from "../sync/sync";

/**
 * Recordatorio semanal para pesarse: el día y la hora se guardan en la API, que manda el aviso Web Push a la
 * suscripción de cada móvil. La consulta empieza por «avisos» y se guarda en el móvil (persistencia.ts), para que Inicio
 * sepa sin conexión qué día toca pesarse.
 */
export const consultaAvisos = queryOptions({ queryKey: ["avisos"], queryFn: () => api<EstadoAvisos>("/avisos") });

/** Recordatorio de la cuenta del móvil; el de por defecto (lunes a las 8:00, apagado) mientras no hay otro. */
export function useRecordatorio(): { recordatorio: Recordatorio; clavePublica: string | null; cargado: boolean } {
  const { perfilCuenta } = useSync();
  const q = useQuery({ ...consultaAvisos, enabled: !!perfilCuenta, retry: 1 });
  return { recordatorio: q.data?.recordatorio ?? RECORDATORIO_POR_DEFECTO, clavePublica: q.data?.clavePublica ?? null, cargado: !!q.data };
}

export const textoRecordatorio = (r: Recordatorio) => {
  const dia = NOMBRE_DIA[r.dia]!;
  return `${dia.charAt(0).toLocaleUpperCase("es-ES")}${dia.slice(1)}, ${Number(r.hora.slice(0, 2))}:${r.hora.slice(3)}`;
};

/** ¿Puede este navegador recibir avisos? En el iPhone, solo con la app añadida a la pantalla de inicio (iOS 16.4 o más). */
export const puedeRecibirAvisos = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const deBase64url = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

export type ResultadoSuscripcion = "ok" | "denegado" | "sin-soporte";

/** Pide permiso (tiene que ser al tocar), suscribe este móvil y manda la suscripción a la API. */
export async function suscribirEsteMovil(clavePublica: string): Promise<ResultadoSuscripcion> {
  if (!puedeRecibirAvisos()) return "sin-soporte";
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") return "denegado";
  const registro = await navigator.serviceWorker.ready;
  const s = (await registro.pushManager.getSubscription())
    ?? await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64url(clavePublica) });
  await api("/avisos/suscripcion", s.toJSON());
  return "ok";
}

/** Guarda día, hora y si está activo, con la zona horaria del móvil. */
export async function guardarRecordatorio(r: Recordatorio) {
  const estado = await api<EstadoAvisos>("/avisos", { ...r, zona: Intl.DateTimeFormat().resolvedOptions().timeZone });
  clienteConsultas.setQueryData(consultaAvisos.queryKey, estado);
  return estado;
}
