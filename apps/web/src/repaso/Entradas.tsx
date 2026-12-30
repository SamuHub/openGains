import { claveResumen, type PeriodoResumen, resumenesRecientes, tituloResumen } from "@opengains/core";
import { Link } from "react-router";
import { ConPunto } from "../ui/Cabecera";
import { Paso } from "../ui/Entrada";
import { Icono } from "../ui/Icono";
import { ahora, usePrimerDia, useResumenNuevo } from "./datos";

const TIPO = { semana: "Semana", mes: "Mes", año: "Año" } as const;
const ruta = (p: PeriodoResumen) => `/repaso/${p.tipo}/${p.inicio}`;

/** Inicio: el resumen recién abierto y sin ver (el domingo desde las 20:00, y el mes y el año el último día). */
export function AvisoResumen() {
  const p = useResumenNuevo();
  if (!p) return null;
  const { titulo, fechas } = tituloResumen(p);
  return (
    <Paso as="section" aria-label="Wrapped">
      <Link to={ruta(p)} className="tarjeta tarjeta-tinta aviso-resumen">
        <span className="aviso-resumen-texto">
          <span className="sec">{fechas}</span>
          <b><ConPunto texto={titulo} /></b>
        </span>
        <span className="aviso-resumen-play" aria-hidden="true"><Icono n="play" /></span>
      </Link>
    </Paso>
  );
}

/** Al final de Inicio: los últimos resúmenes para volver a verlos, del más reciente al más antiguo. */
export function Wrappeds() {
  const desde = usePrimerDia();
  if (!desde) return null;
  const { dia, hora } = ahora();
  const lista = resumenesRecientes(dia, hora, undefined, desde);
  if (!lista.length) return null;
  return (
    <Paso as="section" className="tarjeta inicio-wrappeds" aria-labelledby="inicio-wrappeds">
      <h2 id="inicio-wrappeds" className="inicio-titulo"><ConPunto texto="Wrappeds" /></h2>
      <ul className="lista-resumenes">
        {lista.map((p) => {
          const { corto } = tituloResumen(p);
          return (
            <li key={claveResumen(p)}>
              <Link to={ruta(p)} className={`resumen-${p.tipo}`}>
                <span className="sec">{TIPO[p.tipo]}</span>
                <b className="num">{corto}</b>
              </Link>
            </li>
          );
        })}
      </ul>
    </Paso>
  );
}
