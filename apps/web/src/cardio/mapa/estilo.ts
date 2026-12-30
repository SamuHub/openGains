import type { StyleSpecification } from "maplibre-gl";

/**
 * Estilo propio del mapa sobre el esquema de teselas de Protomaps (v4): apagado y sin rótulos, para que
 * la ruta roja mande. Los colores salen de los tokens del tema en uso (tokens.css).
 */
export interface ColoresMapa {
  fondo: string; tierra: string; agua: string; parque: string; edificio: string; calle: string; camino: string;
  ruta: string; contorno: string; marca: string; borde: string;
}

const token = (nombre: string) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

export function coloresMapa(): ColoresMapa {
  return {
    fondo: token("--mapa"),
    tierra: token("--mapa"),
    agua: token("--mapa-agua"),
    parque: token("--mapa-parque"),
    edificio: token("--mapa-parque"),
    calle: token("--mapa-calle"),
    camino: token("--tinta-3"),
    ruta: token("--rojo"),
    contorno: token("--ruta-contorno"),
    marca: token("--tinta"),
    borde: token("--fondo"),
  };
}

const PARQUES = ["park", "national_park", "nature_reserve", "forest", "wood", "grass", "garden", "golf_course", "cemetery", "recreation_ground", "village_green", "meadow", "pitch"];

export function estiloMapa(url: string, c: ColoresMapa): StyleSpecification {
  const fuente = "madrid";
  return {
    version: 8,
    sources: {
      [fuente]: { type: "vector", url: `pmtiles://${url}`, attribution: "© <a href=\"https://openstreetmap.org/copyright\">OpenStreetMap</a>" },
    },
    layers: [
      { id: "fondo", type: "background", paint: { "background-color": c.fondo } },
      { id: "tierra", type: "fill", source: fuente, "source-layer": "earth", paint: { "fill-color": c.tierra } },
      { id: "parques", type: "fill", source: fuente, "source-layer": "landuse", filter: ["in", ["get", "kind"], ["literal", PARQUES]], paint: { "fill-color": c.parque } },
      { id: "agua", type: "fill", source: fuente, "source-layer": "water", paint: { "fill-color": c.agua } },
      { id: "rios", type: "line", source: fuente, "source-layer": "physical_line", filter: ["in", ["get", "kind"], ["literal", ["river", "canal", "stream"]]],
        paint: { "line-color": c.agua, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.5, 15, 3] } },
      { id: "edificios", type: "fill", source: fuente, "source-layer": "buildings", minzoom: 14, paint: { "fill-color": c.edificio, "fill-opacity": 0.7 } },
      { id: "caminos", type: "line", source: fuente, "source-layer": "roads", minzoom: 13, filter: ["==", ["get", "kind"], "path"],
        paint: { "line-color": c.camino, "line-width": 1, "line-dasharray": [2, 2] } },
      { id: "calles", type: "line", source: fuente, "source-layer": "roads", filter: ["in", ["get", "kind"], ["literal", ["minor_road", "other"]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": c.calle, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 12, 0.5, 15, 4, 18, 14] } },
      { id: "avenidas", type: "line", source: fuente, "source-layer": "roads", filter: ["in", ["get", "kind"], ["literal", ["major_road", "highway"]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": c.calle, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 8, 0.8, 15, 7, 18, 22] } },
    ],
  };
}
