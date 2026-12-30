import { decodificarTrazado, limpiar, nombreDeporte, proyectarRuta, type Actividad } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { Link } from "react-router";
import { db } from "../db/db";
import { Icono } from "../ui/Icono";
import { ICONO_DEPORTE, lineaActividad } from "./formato";
import { IlustracionDeporte } from "./Ilustracion";

/** La ruta en pequeño de una actividad con trazado o, si no, la ilustración de su deporte (o su icono). */
export function MiniaturaActividad({ actividad: a, className = "" }: { actividad: Actividad; className?: string }) {
  const t = useLiveQuery(() => db.trazados.get(a.id), [a.id]);
  const ruta = useMemo(() => {
    try {
      if (!t || t.borrado || t.perfilId !== a.perfilId || a.fuente === "manual") return null;
      const { puntos } = decodificarTrazado(t.puntos);
      return proyectarRuta(limpiar(puntos), 64, 48, 5);
    } catch { return null; }
  }, [a.perfilId, t]);
  return (
    <span className={`cardio-miniatura${a.fuente === "manual" ? " cardio-miniatura-deporte" : ""} ${className}`} aria-hidden="true">
      {ruta ? <svg viewBox="0 0 64 48"><path className="linea-ruta" d={ruta.d} /></svg>
        : a.fuente === "manual" ? <IlustracionDeporte deporte={a.deporte} /> : <Icono n={ICONO_DEPORTE[a.deporte]} />}
    </span>
  );
}

/** Una actividad en una lista: la miniatura, el nombre, la fecha y su línea corta. */
export function Fila({ actividad: a, record }: { actividad: Actividad; record: boolean }) {
  return (
    <Link to={`/cardio/${a.id}`}>
      <MiniaturaActividad actividad={a} />
      <span className="cardio-fila-texto">
        <b>{a.nota.trim() || nombreDeporte(a.deporte)}</b>
        <span className="sec">{new Date(a.inicio).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · {lineaActividad(a)}</span>
        {record && <small className="cardio-record">Récord</small>}
      </span>
      <Icono n="der" />
    </Link>
  );
}
