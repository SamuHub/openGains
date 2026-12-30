import createClient, { type ClientPathsWithMethod, type MaybeOptionalInit, type MethodResponse } from "openapi-fetch";
import type { paths } from "./nutricion.gen";

/**
 * Cliente del servicio de nutrición (apps/nutricion, FastAPI) con los tipos generados de su OpenAPI
 * (`npm run tipos:nutricion`). Misma web y misma identidad: Access pone la cookie y en desarrollo
 * la API usa AUTH_DEV_EMAIL.
 */
export const BASE_NUTRICION = "/api/nutricion";

/**
 * El servicio rechaza (403) las escrituras sin `X-Food-Client: 1`: una cabecera no simple que, con su lista de orígenes,
 * impide escrituras desde otros sitios (CSRF). Se manda en todas las peticiones.
 */
export const CABECERAS_NUTRICION = { "X-Food-Client": "1" } as const;

/**
 * Tiempo máximo de cada petición. Si la red tira los paquetes sin avisar (los bloqueos de IP de Cloudflare en España),
 * fetch se queda esperando minutos: así falla como «sin conexión» y lo guardado va a la cola en vez de quedarse colgado.
 */
export const ESPERA_MAX_NUTRICION = 15_000;
export function fetchConEspera(entrada: RequestInfo | URL, init?: RequestInit, base: typeof fetch = fetch): Promise<Response> {
  const tiempo = AbortSignal.timeout(ESPERA_MAX_NUTRICION);
  const propia = init?.signal ?? (entrada instanceof Request ? entrada.signal : undefined);
  const signal = !propia ? tiempo : typeof AbortSignal.any === "function" ? AbortSignal.any([propia, tiempo]) : propia;
  // Con la sesión de Access caducada la respuesta es una redirección a su login: sin seguirla, `pedir` la ve como 401
  // en vez de un fallo de CORS que parecería «sin conexión».
  return base(entrada, { ...init, redirect: "manual", signal });
}

/** `base` y `fetch` solo cambian en los tests (Node no admite URL relativas). */
export const crearClienteNutricion = ({ base = BASE_NUTRICION, fetch: fetchPropio }: { base?: string; fetch?: typeof fetch } = {}) =>
  createClient<paths>({ baseUrl: base, headers: CABECERAS_NUTRICION, fetch: fetchPropio ?? ((pedido: Request) => fetchConEspera(pedido)) });

export const nutricion = crearClienteNutricion();

export type ClienteNutricion = typeof nutricion;
export type RutaGet = ClientPathsWithMethod<ClienteNutricion, "get">;
export type OpcionesGet<R extends RutaGet> = MaybeOptionalInit<paths[R], "get">;
export type DatosGet<R extends RutaGet> = MethodResponse<ClienteNutricion, "get", R>;

/** Fallo de una petición al servicio de nutrición. `estado` 0 = sin respuesta (sin conexión o servicio caído antes de responder). */
export class ErrorNutricion extends Error {
  override readonly name = "ErrorNutricion";
  constructor(readonly estado: number, mensaje: string, readonly detalle?: unknown, readonly peticion?: string | null) {
    super(mensaje);
  }
  get sinConexion() { return this.estado === 0; }
  /** Errores que no se arreglan repitiendo la misma petición. */
  get definitivo() { return this.estado >= 400 && this.estado < 500 && this.estado !== 408 && this.estado !== 429; }
}

/** Mensaje para la interfaz. El `detail` de FastAPI va en inglés y se conserva en `detalle`. */
export function mensajeDeEstado(estado: number): string {
  if (estado === 0) return "Sin conexión con el servicio de comida.";
  if (estado === 401) return "La sesión ha caducado. Vuelve a entrar.";
  if (estado === 403) return "No tienes permiso para esto.";
  if (estado === 404) return "No existe o ya se ha borrado.";
  if (estado === 409) return "Ha cambiado en otro dispositivo. Vuelve a cargarlo.";
  if (estado === 422) return "Hay datos que no son válidos.";
  if (estado === 429) return "Demasiadas peticiones. Espera un momento.";
  if (estado >= 500) return "El servicio de comida no responde. Inténtalo en un rato.";
  return "No se ha podido completar.";
}

const esCancelacion = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/**
 * Espera una llamada del cliente y devuelve sus datos, o lanza `ErrorNutricion`.
 * Las cancelaciones (AbortSignal) se propagan tal cual, para que TanStack Query las reconozca.
 */
export async function pedir<D>(llamada: Promise<{ data?: D; error?: unknown; response: Response }>): Promise<D> {
  let r: Awaited<typeof llamada>;
  try {
    r = await llamada;
  } catch (e) {
    if (esCancelacion(e)) throw e;
    throw new ErrorNutricion(0, mensajeDeEstado(0), e);
  }
  if (r.response.ok) return r.data as D;
  if (r.response.type === "opaqueredirect") throw new ErrorNutricion(401, mensajeDeEstado(401));
  const cuerpo = r.error as { detail?: unknown; request_id?: string } | string | undefined;
  const detalle = typeof cuerpo === "object" && cuerpo !== null && "detail" in cuerpo ? cuerpo.detail : cuerpo;
  const peticion = r.response.headers.get("X-Request-ID") ?? (typeof cuerpo === "object" ? cuerpo?.request_id : undefined) ?? null;
  throw new ErrorNutricion(r.response.status, mensajeDeEstado(r.response.status), detalle, peticion);
}
