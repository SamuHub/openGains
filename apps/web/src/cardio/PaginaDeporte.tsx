import {
  bloquesPorSesion, COLORES_ESCALADA, esDeporteManual, fechaLocal, mesesDeporte, mesesEscalada, nombreDeporte, piramideEscalada,
  resumenFutbol, sumarDias, type Actividad, type DeporteManual,
} from "@opengains/core";
import { Navigate, useParams } from "react-router";
import { useEstado } from "../estado";
import { ConPunto } from "../ui/Cabecera";
import { GraficaBarras } from "../ui/GraficaBarras";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { useActividades } from "./datos";
import { Presa } from "./Detalles";
import { Fila } from "./Fila";
import { duracionCorta } from "./formato";
import { IlustracionDeporte } from "./Ilustracion";

const mesCorto = (mes: string) => new Date(`${mes}-15T12:00:00`).toLocaleDateString("es-ES", { month: "short" }).replace(".", "");
const mesLargo = (mes: string) => new Date(`${mes}-15T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
const diaCorto = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "");
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
/** Eje de recuentos: con pocas sesiones las marcas van de 0,5 en 0,5 y solo se rotulan las enteras. */
const entero = (n: number) => (Number.isInteger(n) ? String(n) : "");
const NOMBRE_COLOR = new Map(COLORES_ESCALADA.map((c) => [c.color, c.nombre]));

/** Página de un deporte a mano, desde Actividad › Deportes: totales, por mes, lo propio de escalada y fútbol y sus sesiones. */
export function PaginaDeporte() {
  const { deporte = "" } = useParams();
  const { perfilId } = useEstado();
  const volver = useVolver("/cardio?ver=deportes");
  const actividades = useActividades(perfilId);
  if (!esDeporteManual(deporte)) return <Navigate to="/cardio?ver=deportes" replace />;
  if (!actividades) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  const lista = actividades.filter((a) => a.fuente === "manual" && a.deporte === deporte);
  const hoy = fechaLocal();
  const nombre = nombreDeporte(deporte);
  const tiempo = lista.reduce((s, a) => s + a.duracion, 0);
  const primera = lista.at(-1);
  return (
    <main className="pagina actividad deporte-pagina">
      <div className="actividad-mapa actividad-banda">
        <IlustracionDeporte deporte={deporte} />
        <button className="icono-btn boton-flotante" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
      </div>
      <section className="tarjeta actividad-tarjeta" aria-labelledby="deporte-titulo">
        <h1 id="deporte-titulo" className="titulo-detalle"><ConPunto texto={nombre} /></h1>
        {primera && <p className="sec actividad-cuando">Desde el {new Date(primera.inicio).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}</p>}
        <dl className="cardio-cifras cardio-cifras-2">
          <div><dd className="num">{lista.length}</dd><dt>{lista.length === 1 ? "Sesión" : "Sesiones"}</dt></div>
          <div><dd className="num">{tiempo ? duracionCorta(tiempo) : "0"}</dd><dt>Tiempo</dt></div>
        </dl>
      </section>
      {deporte === "bloque" && <Escalada lista={lista} hoy={hoy} />}
      {deporte === "futbol" && <Futbol lista={lista} />}
      <PorMes lista={lista} deporte={deporte} hoy={hoy} />
      <section aria-labelledby="deporte-sesiones">
        <h2 className="h2" id="deporte-sesiones"><ConPunto texto="Sesiones" /></h2>
        {lista.length
          ? <ul className="cardio-lista">{lista.map((a) => <li key={a.id}><Fila actividad={a} record={false} /></li>)}</ul>
          : <p className="vacio-linea"><Icono n="calendario" />Aún no hay sesiones.</p>}
      </section>
    </main>
  );
}

/** Sesiones de los últimos 6 meses, con el tiempo en el detalle de cada barra. */
function PorMes({ lista, deporte, hoy }: { lista: Actividad[]; deporte: DeporteManual; hoy: string }) {
  const meses = mesesDeporte(lista, deporte, hoy, 6);
  if (!lista.length) return null;
  return (
    <section className="tarjeta modulo-progreso" aria-labelledby="deporte-meses">
      <h2 className="h2" id="deporte-meses">Por mes</h2>
      <p className="sec">Sesiones en los últimos 6 meses</p>
      <GraficaBarras etiqueta="Sesiones por mes" fmtY={entero} alto={180}
        barras={meses.map((m) => ({ x: m.mes, y: m.sesiones, ref: null, clase: "cardio" }))}
        fmtX={(x) => mesCorto(x)}
        detalle={(b) => {
          const m = meses.find((x) => x.mes === b.x)!;
          return `${mesLargo(m.mes)}: ${plural(m.sesiones, "sesión", "sesiones")}${m.tiempo ? ` · ${duracionCorta(m.tiempo)}` : ""}`;
        }} />
    </section>
  );
}

/** Escalada: la pirámide de los últimos 3 meses, el color más difícil de cada mes y los bloques de las últimas sesiones. */
function Escalada({ lista, hoy }: { lista: Actividad[]; hoy: string }) {
  const desde = sumarDias(hoy, -89);
  const recientes = lista.filter((a) => fechaLocal(new Date(a.inicio)) >= desde);
  const piramide = piramideEscalada(recientes);
  const tope = piramide.findLastIndex((p) => p.bloques > 0);
  const mayor = Math.max(...piramide.map((p) => p.bloques));
  const meses = mesesEscalada(lista, hoy, 6);
  const sesiones = bloquesPorSesion(lista, 12);
  if (!sesiones.length) return (
    <p className="vacio-linea deporte-vacio"><Icono n="presa" />Apunta los bloques de cada sesión para ver tu pirámide.</p>
  );
  return (
    <>
      {tope >= 0 && (
        <section className="tarjeta modulo-progreso" aria-labelledby="deporte-piramide">
          <h2 className="h2" id="deporte-piramide">Pirámide</h2>
          <p className="sec">Bloques por color, últimos 3 meses</p>
          {/* Del más difícil conseguido al más fácil: la forma de pirámide dice si la base sostiene el tope. */}
          <ul className="detalle-barras deporte-piramide" aria-label="Bloques por color">
            {piramide.slice(0, tope + 1).reverse().map(({ color, bloques }) => {
              const c = COLORES_ESCALADA.find((x) => x.color === color)!;
              return (
                <li key={color}>
                  <Presa color={color} />
                  <span className="detalle-barras-nombre">{c.nombre} <small className="sec">{c.grado}</small></span>
                  <span className="detalle-carril" aria-hidden="true">{bloques > 0 && <span style={{ width: `${(bloques / mayor) * 100}%` }} />}</span>
                  <b className="num">{bloques}</b>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section className="tarjeta modulo-progreso" aria-labelledby="deporte-maximo">
        <h2 className="h2" id="deporte-maximo">Color más difícil</h2>
        <p className="sec">Por mes</p>
        <ol className="deporte-meses">
          {meses.map((m) => (
            <li key={m.mes} aria-label={`${mesLargo(m.mes)}: ${m.maximo ? NOMBRE_COLOR.get(m.maximo)!.toLowerCase() : "sin bloques"}`}>
              {m.maximo ? <Presa color={m.maximo} /> : <span className="deporte-meses-nada" aria-hidden="true" />}
              <span aria-hidden="true">{mesCorto(m.mes)}</span>
            </li>
          ))}
        </ol>
      </section>
      {sesiones.length > 1 && (
        <section className="tarjeta modulo-progreso" aria-labelledby="deporte-bloques">
          <h2 className="h2" id="deporte-bloques">Bloques por sesión</h2>
          <p className="sec">Últimas {sesiones.length} sesiones con bloques</p>
          <GraficaBarras etiqueta="Bloques por sesión" fmtY={entero} alto={180}
            barras={sesiones.map((s) => ({ x: s.id, y: s.bloques, ref: null, clase: "cardio" }))}
            fmtX={(x, i, n) => (i === 0 || i === n - 1 ? diaCorto(sesiones.find((s) => s.id === x)!.dia) : null)}
            detalle={(b) => {
              const s = sesiones.find((x) => x.id === b.x)!;
              return `${diaCorto(s.dia)}: ${plural(s.bloques, "bloque", "bloques")}${s.maximo ? `, máx. ${NOMBRE_COLOR.get(s.maximo)!.toLowerCase()}` : ""}`;
            }} />
        </section>
      )}
    </>
  );
}

/** Fútbol: partidos, entrenos y goles, y el balance de resultados. */
function Futbol({ lista }: { lista: Actividad[] }) {
  const r = resumenFutbol(lista);
  const resultados = r.ganados + r.empatados + r.perdidos;
  if (!r.partidos && !r.entrenos && !r.goles) return (
    <p className="vacio-linea deporte-vacio"><Icono n="balon" />Apunta el partido en cada sesión para ver tu balance.</p>
  );
  const tramos = [
    { clave: "ganado", nombre: r.ganados === 1 ? "ganado" : "ganados", n: r.ganados },
    { clave: "empatado", nombre: r.empatados === 1 ? "empatado" : "empatados", n: r.empatados },
    { clave: "perdido", nombre: r.perdidos === 1 ? "perdido" : "perdidos", n: r.perdidos },
  ];
  return (
    <section className="tarjeta modulo-progreso" aria-labelledby="deporte-balance">
      <h2 className="h2" id="deporte-balance">Partidos</h2>
      <dl className="cardio-cifras">
        <div><dd className="num">{r.partidos}</dd><dt>{r.partidos === 1 ? "Partido" : "Partidos"}</dt></div>
        <div><dd className="num">{r.entrenos}</dd><dt>{r.entrenos === 1 ? "Entreno" : "Entrenos"}</dt></div>
        <div><dd className="num">{r.goles}</dd><dt>{r.goles === 1 ? "Gol" : "Goles"}</dt></div>
      </dl>
      {resultados > 0 && <>
        <div className="deporte-balance" role="img" aria-label={`Balance: ${tramos.map((t) => `${t.n} ${t.nombre}`).join(", ")}`}>
          {tramos.filter((t) => t.n).map((t) => <span key={t.clave} className={`deporte-balance-${t.clave}`} style={{ flexGrow: t.n }} />)}
        </div>
        <ul className="deporte-balance-leyenda" aria-hidden="true">
          {tramos.map((t) => <li key={t.clave}><span className={`deporte-balance-${t.clave}`} /><b className="num">{t.n}</b> {t.nombre}</li>)}
        </ul>
      </>}
    </section>
  );
}
