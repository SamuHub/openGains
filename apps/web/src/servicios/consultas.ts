import { QueryClient, queryOptions, type QueryKey } from "@tanstack/react-query";
import { type DatosGet, ErrorNutricion, nutricion, type OpcionesGet, pedir, type RutaGet } from "./nutricion";

/**
 * Claves de TanStack Query para el servicio de nutrición: `["nutricion", ...segmentos de la ruta, parámetros]`.
 * Así se invalida por prefijo: `["nutricion", "meals"]` alcanza el día, el detalle y cualquier otra consulta de comidas.
 */
export function claveNutricion(ruta: string, parametros?: unknown): QueryKey {
  const segmentos = ruta.split("/").filter(Boolean);
  return parametros === undefined ? ["nutricion", ...segmentos] : ["nutricion", ...segmentos, parametros];
}

/** Opciones de consulta para un GET tipado: `useQuery(consultaNutricion("/users/me"))`. */
export function consultaNutricion<R extends RutaGet>(ruta: R, opciones?: OpcionesGet<R>) {
  return queryOptions({
    queryKey: claveNutricion(ruta, (opciones as { params?: unknown } | undefined)?.params),
    // Los genéricos de openapi-fetch no se dejan reenviar sin perder la inferencia: la ruta y las opciones ya están tipadas arriba.
    queryFn: ({ signal }) => pedir(nutricion.GET(ruta as never, { ...(opciones as object), signal } as never)) as Promise<DatosGet<R>>,
  });
}

/** Repite los fallos pasajeros (sin conexión, 5xx), nunca los definitivos (4xx). */
export const reintentar = (intentos: number, error: unknown) => intentos < 2 && !(error instanceof ErrorNutricion && error.definitivo);

export const crearClienteConsultas = () => new QueryClient({
  defaultOptions: {
    // Un día de gcTime: lo guardado en el móvil (persistencia.ts) sigue sirviendo sin conexión al volver a abrir.
    queries: { staleTime: 30_000, gcTime: 24 * 60 * 60_000, retry: reintentar, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
});

export const clienteConsultas = crearClienteConsultas();

/** Lo consultado en estos últimos minutos es lo que se puede volver a ver al salir de una pantalla. */
const RECIENTE = 10 * 60_000;

/**
 * Tras guardar algo, antes de volver: invalida lo de `clave` (todo lo de nutrición, si no se dice) y espera a tener
 * de nuevo lo que está en pantalla y lo que se ha consultado hace poco. Así la pantalla a la que se vuelve se pinta
 * ya con los datos nuevos, sin un instante con los de antes (las consultas que no están en pantalla no se recargan solas).
 * `incluir` deja fuera consultas, como la de una comida recién eliminada.
 */
export async function refrescarNutricion({ clave = ["nutricion"], incluir = () => true, cliente = clienteConsultas }: {
  clave?: QueryKey; incluir?: (clave: QueryKey) => boolean; cliente?: QueryClient;
} = {}) {
  const desde = Date.now() - RECIENTE;
  await cliente.invalidateQueries({ queryKey: clave, predicate: (c) => incluir(c.queryKey), refetchType: "none" });
  await cliente.refetchQueries({
    queryKey: clave, type: "all",
    predicate: (c) => incluir(c.queryKey) && (c.getObserversCount() > 0 || c.state.dataUpdatedAt > desde),
  });
}
