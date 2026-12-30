import type { Serie, Sesion } from "@opengains/core";
import type { ReactNode } from "react";
import { Icono } from "../ui/Icono";

export type HistEjercicio = { sesion: Sesion; series: Serie[] }[];
export const entrenos = (n: number) => (n === 1 ? "1 entreno" : `${n} entrenos`);

/** Entrenos de un historial, de reciente a antiguo. Uno puede tener el ejercicio dos veces: se elige y se cuenta una. */
export const idsDeEntrenos = (hist: HistEjercicio) => [...new Set(hist.map((h) => h.sesion.id))].reverse();

/** Lista para marcar en qué entrenos se aplica un cambio del historial. `fuera` son los desmarcados. */
export function ElegirEntrenos({ hist, fuera, setFuera, detalle }: {
  hist: HistEjercicio; fuera: string[]; setFuera: (ids: string[]) => void; detalle: (series: Serie[], marcado: boolean) => ReactNode;
}) {
  const ids = idsDeEntrenos(hist), alguno = ids.some((id) => !fuera.includes(id));
  return (
    <>
      <div className="pasar-cab">
        <h3 className="lista-titulo">Entrenos</h3>
        {ids.length > 1 && <button className="btn-texto" onClick={() => setFuera(alguno ? ids : [])}>{alguno ? "Desmarcar todos" : "Marcar todos"}</button>}
      </div>
      <ul className="filas">
        {ids.map((id) => {
          const de = hist.filter((h) => h.sesion.id === id), marcado = !fuera.includes(id);
          return (
            <li key={id} className="fila-ej">
              <button className="fila-ej-btn" aria-pressed={marcado} onClick={() => setFuera(marcado ? [...fuera, id] : fuera.filter((x) => x !== id))}>
                <span className="fila-ej-texto">
                  <span className="fila-ej-nombre">{new Date(de[0]!.sesion.inicio).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
                  {detalle(de.flatMap((h) => h.series), marcado)}
                </span>
                <span className={`disco disco-peq ${marcado ? "lleno" : ""}`} aria-hidden="true"><Icono n="check" tam={18} /></span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
