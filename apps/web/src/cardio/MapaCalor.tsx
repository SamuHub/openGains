import { decodificarTrazado, dentroDelMapa, encuadreHabitual, proyectarRutas, tramosDeRuta, type Actividad } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { lazy, Suspense, useMemo, useState } from "react";
import { db } from "../db/db";
import { ConPunto } from "../ui/Cabecera";
import { useMapa } from "./mapa/disponible";

const CalorGL = lazy(() => import("./mapa/CalorGL"));
const ANCHO = 360, ALTO = 280;

/** Tramos simplificados de todas las salidas con trazado (las de otra persona o borradas no cuentan). */
function useTramos(actividades: Actividad[]) {
  const ids = useMemo(() => actividades.map((a) => a.id), [actividades]);
  const perfil = actividades[0]?.perfilId;
  const trazados = useLiveQuery(() => db.trazados.bulkGet(ids), [ids]);
  return useMemo(() => {
    if (!trazados) return undefined;
    const rutas = trazados.flatMap((t) => {
      if (!t || t.borrado || t.perfilId !== perfil) return [];
      try {
        const { puntos, huecos } = decodificarTrazado(t.puntos);
        const tramos = tramosDeRuta(puntos, huecos);
        return tramos.length ? [tramos] : [];
      } catch { return []; }
    });
    return { salidas: rutas.length, porSalida: rutas, tramos: rutas.flat() };
  }, [trazados, perfil]);
}

/**
 * Mapa de calor de Correr: todas las rutas encima, en rojo semitransparente, encuadradas en las salidas habituales
 * (sin las que quedan a más de 15 km). Primero el dibujo en SVG (al momento y sin conexión) y, si hay mapa y la zona cabe en él, MapLibre
 * encima cuando ya está pintado. Sale con dos salidas con trazado o más.
 */
export function MapaCalor({ actividades }: { actividades: Actividad[] }) {
  const datos = useTramos(actividades);
  const info = useMapa();
  const [listo, setListo] = useState(false);
  const [fallo, setFallo] = useState(false);
  const recuadro = useMemo(() => (datos ? encuadreHabitual(datos.porSalida) : null), [datos]);
  const caminos = useMemo(() => (datos && recuadro ? proyectarRutas(datos.tramos, ANCHO, ALTO, recuadro, 16) : []), [datos, recuadro]);
  if (!datos || datos.salidas < 2 || !recuadro) return null;
  const [o, s, e, n] = recuadro;
  const conMapa = !!info && !fallo && dentroDelMapa([{ lat: s, lon: o }, { lat: n, lon: e }], info.recuadro);
  return (
    <section aria-labelledby="mapa-calor">
      <h2 className="h2" id="mapa-calor"><ConPunto texto="Tus rutas" /></h2>
      <figure className={`mapa-ruta mapa-calor${conMapa && listo ? " con-mapa" : ""}`} style={{ height: ALTO }}>
        <figcaption className="solo-lector">Mapa de calor de {datos.salidas} salidas: las calles por las que más corres se ven más intensas</figcaption>
        <svg className="ruta-svg" viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {caminos.map((d, i) => <path key={i} className="linea-calor" d={d} />)}
        </svg>
        {conMapa && (
          <Suspense fallback={null}>
            <CalorGL url={info.url} tramos={datos.tramos} recuadro={recuadro} onListo={() => setListo(true)} onFallo={() => setFallo(true)} />
          </Suspense>
        )}
      </figure>
      <p className="sec mapa-calor-pie">{datos.salidas} salidas</p>
    </section>
  );
}
