import { dentroDelMapa, type PuntoGps, proyectarRuta } from "@opengains/core";
import { lazy, Suspense, useState } from "react";
import { useMapa } from "./mapa/disponible";

const MapaGL = lazy(() => import("./mapa/MapaGL"));

type LatLon = Pick<PuntoGps, "lat" | "lon">;
const ANCHO = 360;
const SIN_CORTES = new Set<number>();

/**
 * Mapa de una ruta. Primero se dibuja la ruta sola (al momento, también sin conexión); si hay mapa
 * y la ruta cabe en él, MapLibre se carga bajo demanda y aparece encima cuando ya está pintado.
 */
export function MapaRuta({ puntos, etiqueta, alto = 170, cursor, cortes = SIN_CORTES }: {
  puntos: LatLon[]; etiqueta: string; alto?: number; cursor?: LatLon; cortes?: ReadonlySet<number>;
}) {
  const info = useMapa();
  const [listo, setListo] = useState(false);
  const [fallo, setFallo] = useState(false);
  const conMapa = !!info && !fallo && dentroDelMapa(puntos, info.recuadro);
  const ruta = proyectarRuta(puntos, ANCHO, alto, 22, cortes);
  const marca = cursor && ruta?.xy(cursor);

  return (
    <figure className={`mapa-ruta${conMapa && listo ? " con-mapa" : ""}`} style={{ height: alto }}>
      <figcaption className="solo-lector">{etiqueta}</figcaption>
      {ruta && (
        <svg className="ruta-svg" viewBox={`0 0 ${ANCHO} ${alto}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <path className="contorno-ruta" d={ruta.d} />
          <path className="linea-ruta" d={ruta.d} />
          <circle className="marca-mapa" cx={ruta.inicio.x} cy={ruta.inicio.y} r="5" />
          {marca && <circle className="cursor-mapa" cx={marca.x} cy={marca.y} r="5" />}
          <path className="bandera-svg" transform={`translate(${ruta.fin.x} ${ruta.fin.y})`} d="M0 0v-19h12l-3 4 3 4H0" />
        </svg>
      )}
      {conMapa && (
        <Suspense fallback={null}>
          <MapaGL url={info.url} puntos={puntos} cursor={cursor} cortes={cortes} onListo={() => setListo(true)} onFallo={() => setFallo(true)} />
        </Suspense>
      )}
    </figure>
  );
}
