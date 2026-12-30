import {
  type ConexionSalud, type DiaPasos, pasosPorDia, pasosPorHora, type RespuestaDias, type RespuestaMuestras, sumarDias,
} from "@opengains/core";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { actividadesEntre } from "../cardio/datos";
import { useDuenoDelMovil } from "../lib/peso";
import { api, useSync } from "../sync/sync";
import { clienteConsultas } from "./consultas";

/**
 * Salud del iPhone: HealthySync envía los pasos a la API y la web los lee de ella. Son de la cuenta, o
 * sea, de la dueña del móvil. Las consultas empiezan por «iphone» y se guardan en el móvil (persistencia.ts).
 */
export const consultaConexionSalud = queryOptions({
  queryKey: ["iphone", "conexion"],
  queryFn: () => api<ConexionSalud>("/iphone"),
});

export const crearTokenSalud = async () => {
  const r = await api<{ token: string }>("/iphone/token", {});
  await clienteConsultas.invalidateQueries({ queryKey: ["iphone"] });
  return r.token;
};

export const desconectarSalud = async () => {
  await api("/iphone/desconectar", {});
  await clienteConsultas.invalidateQueries({ queryKey: ["iphone"] });
};

const medianoche = (dia: string) => new Date(`${dia}T00:00:00`).getTime();

/** Muestras de Salud de los días pedidos (la misma consulta para `useDiasPasos` y `usePasosPorHora`). */
function useMuestras(desde: string, hasta: string) {
  const { conexion, perfilCuenta } = useSync();
  const inicio = medianoche(desde), fin = medianoche(sumarDias(hasta, 1));
  return useQuery({
    queryKey: ["iphone", "muestras", desde, hasta],
    queryFn: () => api<RespuestaMuestras>(`/iphone/muestras?desde=${inicio}&hasta=${fin}`),
    enabled: conexion === "conectado" && !!perfilCuenta,
    retry: 1,
  });
}

/**
 * Totales de Salud por día (pasos, metros y pisos, sin restar actividades) entre dos días AAAA-MM-DD, de los resúmenes
 * de la API. Un día sin datos no sale. undefined mientras carga o si no hay cuenta.
 */
export function useDiasSalud(desde: string, hasta: string) {
  const { conexion, perfilCuenta } = useSync();
  return useQuery({
    queryKey: ["iphone", "dias", desde, hasta],
    queryFn: () => api<RespuestaDias>(`/iphone/dias?desde=${desde}&hasta=${hasta}`),
    enabled: conexion === "conectado" && !!perfilCuenta,
    retry: 1,
  }).data?.dias;
}

/** Pasos de cada hora (0 a 23) de un día; undefined mientras carga. */
export function usePasosPorHora(dia: string): number[] | undefined {
  const muestras = useMuestras(dia, dia).data;
  return useMemo(() => muestras && pasosPorHora(muestras.muestras, dia), [muestras, dia]);
}

/**
 * Pasos de los días pedidos (consecutivos) con lo andado fuera de las actividades de la dueña del móvil. Un día sin
 * datos de Salud no sale. undefined mientras carga o si no hay cuenta.
 */
export function useDiasPasos(desde: string, hasta: string): DiaPasos[] | undefined {
  const dueno = useDuenoDelMovil();
  const inicio = medianoche(desde), fin = medianoche(sumarDias(hasta, 1));
  const muestras = useMuestras(desde, hasta);
  const actividades = useLiveQuery(() => (dueno ? actividadesEntre(dueno, inicio, fin) : []), [dueno, inicio, fin]);
  return useMemo(() => {
    if (!muestras.data || !actividades) return undefined;
    const dias: string[] = [];
    for (let d = desde; d <= hasta; d = sumarDias(d, 1)) dias.push(d);
    return pasosPorDia(muestras.data.muestras, actividades, dias);
  }, [muestras.data, actividades, desde, hasta]);
}

/**
 * Como `useDiasPasos`, pero distingue lo que carga (undefined) de cuando no hay Salud que esperar (null: sin conexión,
 * sin cuenta o con error), para que el gasto medido no se quede esperando unos pasos que no van a llegar.
 */
export function useDiasPasosOSinSalud(desde: string, hasta: string): DiaPasos[] | null | undefined {
  const muestras = useMuestras(desde, hasta);
  const dias = useDiasPasos(desde, hasta);
  if (muestras.isError || (!muestras.isLoading && !muestras.data)) return null;
  return dias;
}
