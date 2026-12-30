import { type DehydratedState, dehydrate, hydrate, type Query, type QueryClient } from "@tanstack/react-query";

/**
 * Caché de lectura de la comida en el móvil: las consultas del servicio de nutrición se guardan en
 * localStorage y se recuperan al abrir la app, así que sin conexión se ve lo último que se cargó. Las búsquedas de
 * alimentos no se guardan (pesan y caducan pronto). También se guardan los pasos de Salud (consultas «iphone»).
 */
const CLAVE = "opengains-cache-nutricion";
const VERSION = 1;
const MAXIMO = 2_500_000;

const guardable = (q: Query) => {
  const k = q.queryKey;
  if (q.state.status !== "success") return false;
  return k[0] === "iphone" || k[0] === "avisos" || (k[0] === "nutricion" && !(k[1] === "foods" && k[2] !== "custom"));
};

export function persistirConsultas(cliente: QueryClient): () => void {
  try {
    const texto = localStorage.getItem(CLAVE);
    if (texto) {
      const { v, estado } = JSON.parse(texto) as { v: number; estado: DehydratedState };
      if (v === VERSION) {
        hydrate(cliente, estado);
        // Lo guardado se ve al momento pero se vuelve a pedir al usarse: aunque tenga menos de staleTime, el
        // servidor pudo cambiar con la app cerrada (otro móvil, o un borrador guardado justo antes de recargar).
        void cliente.invalidateQueries({ queryKey: ["nutricion"], refetchType: "none" });
        void cliente.invalidateQueries({ queryKey: ["iphone"], refetchType: "none" });
      }
    }
  } catch {
    localStorage.removeItem(CLAVE);
  }
  let temporizador = 0;
  const escribir = () => {
    temporizador = 0;
    try {
      const texto = JSON.stringify({ v: VERSION, estado: dehydrate(cliente, { shouldDehydrateQuery: guardable }) });
      if (texto.length < MAXIMO) localStorage.setItem(CLAVE, texto);
    } catch {
      // Sin espacio: se queda la copia anterior.
    }
  };
  const dejar = cliente.getQueryCache().subscribe((e) => {
    if ((e.type === "updated" || e.type === "removed") && !temporizador) temporizador = window.setTimeout(escribir, 1000);
  });
  return () => { dejar(); clearTimeout(temporizador); };
}

/** Al entrar, la copia que hubiera deja de valer: puede ser de otra cuenta. */
export const olvidarConsultas = () => localStorage.removeItem(CLAVE);
