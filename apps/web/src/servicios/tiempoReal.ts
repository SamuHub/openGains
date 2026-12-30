import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { BASE_NUTRICION } from "./nutricion";

/**
 * Invalidación en tiempo real: el servicio de nutrición avisa por WebSocket (`/events`) de qué ámbito ha cambiado
 * para la cuenta (`{"type": "invalidate", "scope": "meals"}`) y aquí se invalidan las consultas afectadas.
 * HTTP sigue siendo la fuente de verdad: si se pierde un aviso, la consulta se pone al día al reconectar o al volver a la app.
 *
 * El socket solo está abierto mientras alguna pantalla usa consultas de nutrición, la app está visible y hay red.
 */

/** Qué consultas toca cada ámbito del servidor (los segmentos de ruta de claveNutricion). */
export const AFECTA: Record<string, readonly string[]> = {
  meals: ["meals", "progress", "recipes", "foods"],
  goals: ["goals", "progress", "onboarding"],
  weight: ["weight", "progress", "goals"],
  recipes: ["recipes"],
};

/** Claves a invalidar por un aviso. Un ámbito desconocido invalida todo lo de nutrición. */
export const clavesAfectadas = (ambito: string): QueryKey[] =>
  AFECTA[ambito]?.map((s) => ["nutricion", s]) ?? [["nutricion"]];

export interface SocketMinimo {
  onopen: ((ev: Event) => unknown) | null;
  onmessage: ((ev: MessageEvent) => unknown) | null;
  onclose: ((ev: CloseEvent) => unknown) | null;
  close(code?: number): void;
}

export interface Entorno {
  url: string;
  crearSocket: (url: string) => SocketMinimo;
  /** La app está a la vista y con red. */
  activa: () => boolean;
  /** Llama a `fn` cuando cambia la visibilidad o la red; devuelve la baja. */
  alCambiar: (fn: () => void) => () => void;
}

export function entornoNavegador(): Entorno {
  const url = new URL(`${BASE_NUTRICION}/events`, location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return {
    url: url.href,
    crearSocket: (u) => new WebSocket(u),
    activa: () => document.visibilityState === "visible" && navigator.onLine,
    alCambiar: (fn) => {
      document.addEventListener("visibilitychange", fn);
      window.addEventListener("online", fn);
      window.addEventListener("offline", fn);
      return () => {
        document.removeEventListener("visibilitychange", fn);
        window.removeEventListener("online", fn);
        window.removeEventListener("offline", fn);
      };
    },
  };
}

/** Cierre por política (1008): identidad caducada o no válida. No se insiste hasta que la app vuelva a primer plano. */
const CIERRE_POLITICA = 1008;
export const ESPERA_CIERRE_MS = 10_000;
export const esperaReconexion = (intento: number) => Math.min(30_000, 1_000 * 2 ** intento);

/** Vigila la caché de consultas y abre o cierra el socket según haga falta. Devuelve la función para pararlo todo. */
export function vigilarInvalidaciones(cliente: QueryClient, entorno: Entorno = entornoNavegador()): () => void {
  const cache = cliente.getQueryCache();
  let socket: SocketMinimo | null = null;
  let intento = 0;
  let abiertoAntes = false;
  let bloqueado = false;
  let reconexion: ReturnType<typeof setTimeout> | undefined;
  let cierre: ReturnType<typeof setTimeout> | undefined;

  const enUso = () => cache.findAll({ queryKey: ["nutricion"] }).some((q) => q.getObserversCount() > 0);

  const abrir = () => {
    const s = entorno.crearSocket(entorno.url);
    socket = s;
    s.onopen = () => {
      intento = 0;
      // Lo que cambió mientras no había socket no llegó: se pone al día todo lo de nutrición.
      if (abiertoAntes) void cliente.invalidateQueries({ queryKey: ["nutricion"] });
      abiertoAntes = true;
    };
    s.onmessage = (ev) => {
      let aviso: { type?: unknown; scope?: unknown };
      try { aviso = JSON.parse(String(ev.data)); } catch { return; }
      if (aviso.type !== "invalidate") return;
      for (const queryKey of clavesAfectadas(String(aviso.scope ?? ""))) void cliente.invalidateQueries({ queryKey });
    };
    s.onclose = (ev) => {
      if (socket !== s) return;
      socket = null;
      if (ev.code === CIERRE_POLITICA) { bloqueado = true; return; }
      reconexion = setTimeout(() => { reconexion = undefined; revisar(); }, esperaReconexion(intento++));
    };
  };

  const cerrar = () => {
    const s = socket;
    socket = null;
    s?.close(1000);
  };

  function revisar() {
    const hace = enUso() && entorno.activa();
    if (hace) {
      clearTimeout(cierre);
      cierre = undefined;
      if (!socket && !reconexion && !bloqueado) abrir();
    } else if (socket && !cierre) {
      // Margen para no cerrar y reabrir al pasar de una pantalla de comida a otra.
      cierre = setTimeout(() => { cierre = undefined; if (!(enUso() && entorno.activa())) cerrar(); }, ESPERA_CIERRE_MS);
    }
  }

  const bajaCache = cache.subscribe((ev) => {
    if (ev.type === "observerAdded" || ev.type === "observerRemoved" || ev.type === "removed") revisar();
  });
  const bajaEntorno = entorno.alCambiar(() => {
    if (entorno.activa()) { bloqueado = false; intento = 0; }
    revisar();
  });
  revisar();

  return () => {
    bajaCache();
    bajaEntorno();
    clearTimeout(reconexion);
    clearTimeout(cierre);
    cerrar();
  };
}
