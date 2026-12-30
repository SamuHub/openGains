import type { PuntoGps } from "@opengains/core";
import { Map as MapaML, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef } from "react";
import { coloresMapa, estiloMapa } from "./estilo";
import { registrarPmtiles } from "./protocolo";

setWorkerUrl(workerUrl);

type LatLon = Pick<PuntoGps, "lat" | "lon">;

/**
 * Mapa de calor sobre las teselas: cada tramo es una línea roja semitransparente, así que las calles por
 * las que más se corre se ven más intensas. Estático, como el mapa de una ruta, y con los colores del tema.
 */
export default function CalorGL({ url, tramos, recuadro, onListo, onFallo }: {
  url: string; tramos: LatLon[][]; recuadro: [number, number, number, number]; onListo: () => void; onFallo: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const avisos = useRef({ onListo, onFallo });
  avisos.current = { onListo, onFallo };

  useEffect(() => {
    if (!caja.current || !tramos.length) return;
    registrarPmtiles();
    const [o, s, e, n] = recuadro;
    const mapa = new MapaML({
      container: caja.current,
      style: estiloMapa(url, coloresMapa()),
      bounds: [[o, s], [e, n]],
      fitBoundsOptions: { padding: 16, maxZoom: 15 },
      interactive: false,
      attributionControl: { compact: true },
      fadeDuration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300,
    });
    // Un elemento por tramo: las transparencias de tramos distintos se suman donde se cruzan.
    const datos = {
      type: "FeatureCollection" as const,
      features: tramos.map((t) => ({ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: t.map((p) => [p.lon, p.lat]) } })),
    };
    const ponerRutas = () => {
      if (!mapa.getSource("rutas")) mapa.addSource("rutas", { type: "geojson", data: datos });
      mapa.addLayer({
        id: "rutas", type: "line", source: "rutas", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": coloresMapa().ruta, "line-opacity": 0.5, "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 15, 4.5] },
      });
    };
    mapa.on("style.load", ponerRutas);
    let pintado = false;
    mapa.once("idle", () => { pintado = true; avisos.current.onListo(); });
    mapa.on("error", () => { if (!pintado) avisos.current.onFallo(); });
    const tema = new MutationObserver(() => mapa.setStyle(estiloMapa(url, coloresMapa())));
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { tema.disconnect(); mapa.remove(); };
  }, [url, tramos, recuadro]);

  return <div ref={caja} className="mapa-gl" />;
}
