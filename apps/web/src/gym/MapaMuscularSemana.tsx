import { inicioSemana, musculosDeDeportes, nombreDeporte, numero, type Agregado } from "@opengains/core";
import type { ReactNode } from "react";
import { useDeportesDesde } from "../cardio/datos";
import { useEstado } from "../estado";
import { Cuerpo, nivelesPorRegion, regionesDeDeportes } from "../ui/Cuerpo";

export function MapaMuscularSemana({ semana, children }: { semana?: Agregado; children?: ReactNode }) {
  const { catalogo, ajustes, perfilId } = useEstado();
  const tax = catalogo.taxonomia;
  const niveles = semana && nivelesPorRegion(semana.musculos, tax, ajustes.objetivoSeries);
  // Los deportes de la semana se rayan encima: se ve qué viene del deporte y qué del gym.
  const deportes = useDeportesDesde(perfilId, inicioSemana(Date.now()));
  const musculos = deportes?.length ? musculosDeDeportes(deportes) : null;
  const rayado = musculos ? regionesDeDeportes(musculos, tax) : undefined;
  // «Otra» no tiene músculos: no se nombra.
  const nombres = deportes ? [...new Set(deportes.filter((a) => a.deporte !== "otro").map((a) => nombreDeporte(a.deporte)))] : [];

  return (
    <>
      <Cuerpo niveles={niveles} deporte={rayado} ancho={64}
        etiqueta={`Mapa muscular de esta semana${nombres.length ? `, con lo trabajado en ${nombres.join(", ").toLowerCase()} rayado` : ""}`} />
      <div className="panel-mapa-texto">
        <h2>Músculos de la semana</h2>
        <span className="sec">{semana?.series
          ? `${semana.series} ${semana.series === 1 ? "serie" : "series"}. ${numero(semana.volumen, 0)} kg`
          : "Aún sin series esta semana"}</span>
        {!!nombres.length && <span className="sec mapa-deporte"><span className="muestra-rayado" aria-hidden="true" />{nombres.join(", ")}</span>}
        {children}
      </div>
    </>
  );
}
