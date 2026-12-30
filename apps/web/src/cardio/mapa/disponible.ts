import type { Recuadro } from "@opengains/core";
import { useEffect, useState } from "react";

/**
 * ¿Hay mapa? Lo dice `/mapas/mapa.json`, que escribe scripts/mapa.sh junto al archivo de teselas. Sin él
 * (o si responde otra cosa, como el index.html de Vite) la ruta se dibuja sin mapa. Cuando cambia la fecha del mapa,
 * se borran las teselas guardadas de la versión anterior.
 */
export const CACHE_MAPA = "opengains-mapa-v1";
const CLAVE = "opengains-mapa";

export interface InfoMapa { url: string; fecha: string; /** Lo que abarca: una ruta que se sale se dibuja sin mapa. */ recuadro: Recuadro }

let comprobacion: Promise<InfoMapa | null> | null = null;

async function comprobar(): Promise<InfoMapa | null> {
  try {
    const r = await fetch("/mapas/mapa.json", { cache: "no-cache" });
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return null;
    const { fecha, recuadro } = (await r.json()) as { fecha?: unknown; recuadro?: unknown };
    if (typeof fecha !== "string" || !/^\d{8}$/.test(fecha)) return null;
    if (!Array.isArray(recuadro) || recuadro.length !== 4 || !recuadro.every(Number.isFinite)) return null;
    try {
      if (localStorage.getItem(CLAVE) !== fecha) {
        if ("caches" in window) await caches.delete(CACHE_MAPA);
        localStorage.setItem(CLAVE, fecha);
      }
    } catch { /* sin almacenamiento: no hay nada que limpiar */ }
    // La fecha en la URL separa en la caché las teselas de cada versión del mapa.
    return { url: `${location.origin}/mapas/mapa.pmtiles?v=${fecha}`, fecha, recuadro: recuadro as unknown as Recuadro };
  } catch {
    return null;
  }
}

/** undefined mientras se comprueba; null si no hay mapa. Se comprueba una vez por sesión, o de nuevo si falló. */
export function useMapa(): InfoMapa | null | undefined {
  const [info, setInfo] = useState<InfoMapa | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    comprobacion ??= comprobar();
    void comprobacion.then((i) => {
      if (!i) comprobacion = null;
      if (vivo) setInfo(i);
    });
    return () => { vivo = false; };
  }, []);
  return info;
}
