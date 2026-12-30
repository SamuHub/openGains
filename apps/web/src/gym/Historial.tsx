import { duracionLarga, numero } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router";
import { historial, type FilaHistorial } from "../db/consultas";
import { useEstado } from "../estado";
import { fechaCorta } from "./Gym";

function FilaSesion({ h }: { h: FilaHistorial }) {
  return (
    <li>
      <Link className="fila-sesion" to={`/historial/${h.sesion.id}`}>
        <span className="fila-sesion-cab"><b>{h.sesion.nombre}</b><span className="sec">{fechaCorta(h.sesion.inicio)}</span></span>
        <span className="sec">{duracionLarga(h.duracion)}. {numero(h.totales.volumen, 0)} kg. {h.totales.series} series</span>
        <span className="sec recorte">{h.ejercicios.join(", ")}</span>
      </Link>
    </li>
  );
}

/** Gym › Historial: los entrenos terminados por meses. El calendario es el general de la cabecera. */
export function Historial() {
  const { perfilId, catalogo, ajustes } = useEstado();
  const lista = useLiveQuery(() => historial(perfilId, catalogo, ajustes), [perfilId, catalogo, ajustes]);
  const meses = new Map<string, FilaHistorial[]>();
  for (const h of lista ?? []) {
    const k = new Date(h.sesion.inicio).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
    meses.set(k, [...(meses.get(k) ?? []), h]);
  }
  return (
    <section className="historial" aria-label="Historial">
      {lista?.length === 0 && <p className="sec vacio-texto">Aún no has terminado ningún entreno. Empieza uno con el botón + de abajo.</p>}
      {[...meses].map(([mes, hs]) => (
        <section key={mes}>
          <div className="seccion-cab">
            <h2 className="h2 mes">{mes[0]!.toUpperCase() + mes.slice(1)}</h2>
            <span className="sec">{hs.length === 1 ? "1 entreno" : `${hs.length} entrenos`}. {numero(hs.reduce((a, h) => a + h.totales.volumen, 0), 0)} kg</span>
          </div>
          <ul className="filas">{hs.map((h) => <FilaSesion key={h.sesion.id} h={h} />)}</ul>
        </section>
      ))}
    </section>
  );
}
