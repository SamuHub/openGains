import { addProtocol } from "maplibre-gl";
import { Protocol } from "pmtiles";

let registrado = false;

/** Registra una vez el protocolo `pmtiles://` de MapLibre (lo usan el mapa de una ruta y el mapa de calor). */
export function registrarPmtiles() {
  if (registrado) return;
  addProtocol("pmtiles", new Protocol().tile);
  registrado = true;
}
