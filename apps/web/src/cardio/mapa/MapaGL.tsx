import { encuadre, type PuntoGps } from "@opengains/core";
import { Map as MapaML, Marker, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef } from "react";
import { coloresMapa, estiloMapa } from "./estilo";
import { registrarPmtiles } from "./protocolo";

// Este módulo se carga bajo demanda (React.lazy): MapLibre no pesa en el resto de la app.
setWorkerUrl(workerUrl);

type LatLon = Pick<PuntoGps, "lat" | "lon">;

/**
 * Mapa de MapLibre con las teselas (PMTiles), la ruta en rojo con su contorno, la salida y la bandera de
 * llegada. Estático (la tarjeta no atrapa el desplazamiento de la página). Cambia de colores con el tema. Si las
 * teselas no cargan antes de pintarse, avisa con `onFallo` y se queda la ruta sin mapa.
 */
export default function MapaGL({ url, puntos, cursor, cortes, onListo, onFallo }: {
  url: string; puntos: LatLon[]; cursor?: LatLon; cortes: ReadonlySet<number>; onListo: () => void; onFallo: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapaActual = useRef<MapaML>(null);
  const avisos = useRef({ onListo, onFallo });
  avisos.current = { onListo, onFallo };

  useEffect(() => {
    if (!caja.current || puntos.length < 2) return;
    registrarPmtiles();
    const [o, s, e, n] = encuadre(puntos)!;
    const reducir = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mapa = new MapaML({
      container: caja.current,
      style: estiloMapa(url, coloresMapa()),
      bounds: [[o, s], [e, n]],
      fitBoundsOptions: { padding: 24, maxZoom: 16 },
      interactive: false,
      attributionControl: { compact: true },
      fadeDuration: reducir ? 0 : 300,
    });
    mapaActual.current = mapa;
    let pintado = false;
    const segmentos: number[][][] = [[]];
    puntos.forEach((p, i) => {
      if (cortes.has(i)) segmentos.push([]);
      segmentos.at(-1)!.push([p.lon, p.lat]);
    });
    const linea = { type: "Feature" as const, properties: {}, geometry: { type: "MultiLineString" as const, coordinates: segmentos.filter((s) => s.length >= 2) } };
    const salida = { type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: [puntos[0]!.lon, puntos[0]!.lat] } };

    // La ruta se vuelve a poner cada vez que se carga un estilo (al cambiar de tema).
    const ponerRuta = () => {
      const c = coloresMapa();
      if (!mapa.getSource("ruta")) mapa.addSource("ruta", { type: "geojson", data: linea });
      if (!mapa.getSource("salida")) mapa.addSource("salida", { type: "geojson", data: salida });
      mapa.addLayer({ id: "ruta-contorno", type: "line", source: "ruta", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.contorno, "line-width": 7 } });
      mapa.addLayer({ id: "ruta", type: "line", source: "ruta", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": c.ruta, "line-width": 4 } });
      mapa.addLayer({ id: "salida", type: "circle", source: "salida", paint: { "circle-radius": 5, "circle-color": c.marca, "circle-stroke-color": c.borde, "circle-stroke-width": 2 } });
    };
    mapa.on("style.load", ponerRuta);

    const bandera = document.createElement("div");
    bandera.className = "bandera-mapa";
    bandera.innerHTML = '<svg width="16" height="22" viewBox="-2 -21 16 23" aria-hidden="true"><path d="M0 0v-19h12l-3 4 3 4H0"/></svg>';
    new Marker({ element: bandera, anchor: "bottom-left" }).setLngLat([puntos.at(-1)!.lon, puntos.at(-1)!.lat]).addTo(mapa);

    mapa.once("idle", () => { pintado = true; avisos.current.onListo(); });
    mapa.on("error", () => { if (!pintado) avisos.current.onFallo(); });

    const tema = new MutationObserver(() => mapa.setStyle(estiloMapa(url, coloresMapa())));
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { tema.disconnect(); mapaActual.current = null; mapa.remove(); };
  }, [url, puntos, cortes]);

  useEffect(() => {
    const mapa = mapaActual.current;
    if (!mapa || !cursor) return;
    const elemento = document.createElement("div");
    elemento.className = "cursor-mapa cursor-mapa-gl";
    const marca = new Marker({ element: elemento }).setLngLat([cursor.lon, cursor.lat]).addTo(mapa);
    return () => { marca.remove(); };
  }, [url, puntos, cortes, cursor]);

  return <div ref={caja} className="mapa-gl" />;
}
