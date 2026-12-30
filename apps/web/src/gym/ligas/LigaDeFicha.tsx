import { type Ejercicio, estadoLiga, nombreRango, type Serie, type Sesion } from "@opengains/core";
import { useCallback, useMemo, useState } from "react";
import { useEstado } from "../../estado";
import { Icono } from "../../ui/Icono";
import { textoSerie } from "../Entreno";
import { Casco, faltaLarga, usePersonaLiga } from "./datos";
import { HojaLiga } from "./HojaLiga";

/** La liga del ejercicio, con lo que falta para la siguiente. Al tocarla, cómo se llega y lo que pide cada liga. */
export function LigaDeFicha({ e, hist }: { e: Ejercicio; hist: { sesion: Sesion; series: Serie[] }[] }) {
  const { catalogo: { ligas } } = useEstado();
  const persona = usePersonaLiga();
  const [abierta, setAbierta] = useState(false);
  const cerrar = useCallback(() => setAbierta(false), []);
  const m = ligas?.ejercicios[e.id];
  const estado = useMemo(() => (ligas && persona
    ? estadoLiga(m, ligas.anclas, persona, hist.map((h) => ({ fecha: h.sesion.inicio, series: h.series })), Date.now(), e.material) : null), [ligas, persona, m, hist, e]);
  if (!ligas || !persona || !m || !estado) return null;
  const { actual, maxima, falta } = estado, mejor = actual ?? maxima;
  return (
    <>
      <button className="tarjeta liga-ficha" onClick={() => setAbierta(true)} aria-haspopup="dialog">
        <Casco rango={mejor.rango} tam={92} apagado={!actual} />
        <span className="crece">
          <b className="liga-nombre">{nombreRango(mejor.rango)}</b>
          <span>{!actual ? "En pausa: 12 semanas sin hacerlo" : falta ? faltaLarga(falta) : "No hay liga más alta"}</span>
          <span className="sec">{actual && maxima.rango > actual.rango ? `La más alta: ${nombreRango(maxima.rango)}` : `Con ${textoSerie({ ...mejor.serie, metros: null }, e.registro, " kg")}`}</span>
        </span>
        <Icono n="der" className="tenue" />
      </button>
      <HojaLiga abierta={abierta} onCerrar={cerrar} e={e} medida={m} persona={persona} estado={estado} />
    </>
  );
}
