import { Panel } from "./Panel";
import { duracionLarga, numero } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { sesionActiva } from "../db/acciones";
import { historial } from "../db/consultas";
import { useEstado } from "../estado";
import { Inicial } from "../perfil/Inicial";
import { Entregas } from "./Entregas";
import { Cabecera } from "../ui/Cabecera";
import { AccesoCuerpo } from "../ui/AccesoCuerpo";
import { CalendarioGeneral } from "../ui/CalendarioGeneral";
import { Hoja } from "../ui/Hoja";
import { Subpestanas } from "../ui/Subpestanas";
import { Ejercicios } from "./Ejercicios";
import { Estadisticas } from "./Estadisticas";
import { Rutinas } from "./Rutinas";

export function fechaCorta(t: number) {
  const d = new Date(t), hoy = new Date();
  const dias = Math.round((new Date(hoy.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  if (dias < 7) return d.toLocaleDateString("es-ES", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase());
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: d.getFullYear() === hoy.getFullYear() ? undefined : "numeric" });
}

type VistaGym = "resumen" | "rutinas" | "ejercicios" | "progreso";
const VISTAS: [VistaGym, string][] = [["resumen", "Resumen"], ["rutinas", "Rutinas"], ["ejercicios", "Ejercicios"], ["progreso", "Progreso"]];

/** Ruta de una pestaña de Gym (`?ver=`), con parámetros propios de la pestaña si los hay. */
export const rutaGym = (ver: VistaGym, extra = "") => (ver === "resumen" ? "/gym" : `/gym?ver=${ver}${extra ? `&${extra}` : ""}`);

/** Las rutas antiguas (/historial, /ejercicios, /estadisticas; /historial va a Rutinas) llevan a su pestaña con sus parámetros. */
export function RedirigirGym({ ver }: { ver: VistaGym }) {
  const { search } = useLocation();
  return <Navigate to={rutaGym(ver, search.slice(1))} replace />;
}

/** Gym: cuatro pestañas en la URL (`?ver=`). Resumen es la semana, los entrenos recibidos y los últimos entrenos. */
export function Gym() {
  const [q, setQ] = useSearchParams();
  // «historial» es el nombre antiguo de la pestaña Rutinas, que lleva los entrenos debajo.
  const ver = q.get("ver") === "historial" ? "rutinas" : q.get("ver");
  const vista = VISTAS.find(([v]) => v === ver)?.[0] ?? "resumen";
  return (
    <main className="pagina gym">
      <Cabecera titulo="Gym">
        <AccesoCuerpo />
        <CalendarioGeneral />
        <Inicial />
      </Cabecera>
      <Subpestanas etiqueta="Gym" opciones={VISTAS} valor={vista}
        onElegir={(v) => setQ(v === "resumen" ? {} : { ver: v }, { replace: true })} />
      {vista === "rutinas" ? <Rutinas />
        : vista === "ejercicios" ? <Ejercicios />
        : vista === "progreso" ? <Estadisticas />
        : <ResumenGym />}
    </main>
  );
}

function ResumenGym() {
  const { perfilId, catalogo, ajustes } = useEstado();
  const nav = useNavigate();
  const activa = useLiveQuery(() => sesionActiva(perfilId), [perfilId]);
  const ultimas = useLiveQuery(() => historial(perfilId, catalogo, ajustes, 3), [perfilId, catalogo, ajustes]);

  return (
    <>
      <Entregas />

      {activa && (
        <button className="tarjeta-activa" onClick={() => nav(`/entreno/${activa.id}`)}>
          <span className="sec">Entreno en curso</span>
          <b>{activa.nombre}</b>
          <span className="btn btn-primario">Volver al entreno</span>
        </button>
      )}

      {!!ultimas?.length && <Panel />}

      <section>
        <div className="seccion-cab">
          <h2 className="h2">Últimos entrenos</h2>
          {!!ultimas?.length && <Link to={rutaGym("rutinas")} replace className="btn-texto">Ver todo</Link>}
        </div>
        {ultimas && ultimas.length === 0 && <p className="sec">Aún no hay entrenos. Empieza uno con el botón + de abajo.</p>}
        <ul className="filas">
          {ultimas?.map((h) => (
            <li key={h.sesion.id}>
              <Link className="fila-sesion" to={`/historial/${h.sesion.id}`}>
                <span className="fila-sesion-cab"><b>{h.sesion.nombre}</b><span className="sec">{fechaCorta(h.sesion.inicio)}</span></span>
                <span className="sec">{duracionLarga(h.duracion)}. {numero(h.totales.volumen, 0)} kg. {h.totales.series} series</span>
                <span className="sec recorte">{h.ejercicios.join(", ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function HojaPasado({ abierta, onCerrar, onCrear }: { abierta: boolean; onCerrar: () => void; onCrear: (inicio: number, minutos: number) => void }) {
  const ayer = new Date(Date.now() - 864e5);
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const [fecha, setFecha] = useState(local(new Date(ayer.setHours(18, 0, 0, 0))));
  const [min, setMin] = useState("60");
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Registrar un entreno pasado">
      <form className="form" onSubmit={(ev) => { ev.preventDefault(); onCrear(new Date(fecha).getTime(), Math.max(1, Number(min) || 60)); }}>
        <label className="campo">
          <span>Fecha y hora de inicio</span>
          <input className="entrada" name="inicio" autoComplete="off" type="datetime-local" value={fecha} max={local(new Date())} onChange={(ev) => setFecha(ev.target.value)} required />
        </label>
        <label className="campo">
          <span>Duración en minutos</span>
          <input className="entrada" name="minutos" autoComplete="off" type="number" inputMode="numeric" min={1} max={600} value={min} onChange={(ev) => setMin(ev.target.value)} required />
        </label>
        <button className="btn btn-primario btn-ancho" type="submit">Crear y añadir ejercicios</button>
      </form>
    </Hoja>
  );
}
