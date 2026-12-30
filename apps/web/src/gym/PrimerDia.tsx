import { textoMarca } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router";
import { useEstado } from "../estado";
import { Icono } from "../ui/Icono";
import { principales } from "./principales";

/** «3 oct» o, de otro año, «3 oct 2025». */
function fechaCorta(t: number) {
  const d = new Date(t);
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) }).replace(".", "");
}

/** Desde el primer día: en los ejercicios principales, la primera marca frente a la mejor. */
export function DesdeElPrimerDia() {
  const { perfilId, catalogo } = useEstado();
  const lista = useLiveQuery(() => principales(perfilId, catalogo), [perfilId, catalogo]);
  if (!lista?.length) return null;
  return (
    <section aria-labelledby="primer-dia">
      <h2 className="h2" id="primer-dia">Desde el primer día</h2>
      <ul className="primer-dia">
        {lista.map(({ ejercicio: e, unidad, evolucion: ev }) => {
          const antes = textoMarca(ev.antes, unidad), ahora = textoMarca(ev.ahora, unidad);
          return (
            <li key={e.id}>
              <Link to={`/ejercicios/${e.id}?ver=progreso`} className="primer-dia-fila"
                aria-label={`${e.nombre}: de ${antes.cifra} ${antes.unidad} el ${fechaCorta(ev.desde)} a ${ahora.cifra} ${ahora.unidad}`}>
                <span className="primer-dia-nombre"><b>{e.nombre}</b><span className="sec">Desde el {fechaCorta(ev.desde)}</span></span>
                <span className="primer-dia-cifras num">
                  <span className="sec">{antes.unidad === ahora.unidad ? antes.cifra : `${antes.cifra} ${antes.unidad}`}</span>
                  <Icono n="flecha" tam={16} />
                  <b>{ahora.cifra}<small> {ahora.unidad}</small></b>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
