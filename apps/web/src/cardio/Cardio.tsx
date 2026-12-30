import {
  agruparPorDia, colorMaximoDe, deportesHechos, duracion, fechaLocal, nombreDeporte, numero, pestanaDeActividad,
  rachaCardio, recordsCardio, semanaCardio, semanaDeportes, semanasCardio, sumarDias, type Actividad,
  type PestanaActividad, type UsoDeporte,
} from "@opengains/core";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useEstado } from "../estado";
import { useDuenoDelMovil } from "../lib/peso";
import { Inicial } from "../perfil/Inicial";
import { Cabecera, ConPunto } from "../ui/Cabecera";
import { AccesoCuerpo } from "../ui/AccesoCuerpo";
import { CalendarioGeneral } from "../ui/CalendarioGeneral";
import { GraficaBarras } from "../ui/GraficaBarras";
import { GraficaLinea } from "../ui/GraficaLinea";
import { Icono } from "../ui/Icono";
import { Subpestanas } from "../ui/Subpestanas";
import { useActividades } from "./datos";
import { Presa } from "./Detalles";
import { Fila } from "./Fila";
import { duracionCorta, nombreDistancia } from "./formato";
import { IlustracionDeporte } from "./Ilustracion";
import { MapaCalor } from "./MapaCalor";
import { Movimiento } from "./Movimiento";

type Vista = PestanaActividad | "movimiento";
const NOMBRES: Record<Vista, string> = { correr: "Correr", deportes: "Deportes", movimiento: "Movimiento" };
const corto = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "");
const largo = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long" });

/** Vista de `?ver=`; `progreso` (una pestaña que ya no existe) lleva a Correr. Null si no dice ninguna válida. */
function vistaDeUrl(ver: string | null, conMovimiento: boolean): Vista | null {
  if (ver === "correr" || ver === "progreso") return "correr";
  if (ver === "deportes") return "deportes";
  if (ver === "movimiento" && conMovimiento) return "movimiento";
  return null;
}

/**
 * Actividad: Movimiento (los pasos del iPhone, solo para la dueña del móvil), Deportes (lo apuntado a mano) y Correr
 * (lo del GPS, con su progreso y récords), en `?ver=`. Sin `?ver=`, la pestaña de la última actividad.
 */
export function Cardio() {
  const { perfilId } = useEstado();
  const dueno = useDuenoDelMovil();
  const conMovimiento = dueno === perfilId;
  const [q, setQ] = useSearchParams();
  const actividades = useActividades(perfilId);
  const records = useMemo(() => recordsCardio(actividades ?? []), [actividades]);
  const dias = useMemo(() => agruparPorDia(actividades ?? []), [actividades]);
  const [dia, setDia] = useState<string | null>(null);
  const hoy = fechaLocal();

  const ultima = actividades?.[0];
  const porDefecto: Vista = ultima ? pestanaDeActividad(ultima) : conMovimiento ? "movimiento" : "correr";
  const vista = vistaDeUrl(q.get("ver"), conMovimiento) ?? porDefecto;
  const opciones = ([...(conMovimiento ? ["movimiento" as const] : []), "deportes", "correr"] as Vista[]).map((v) => [v, NOMBRES[v]] as [Vista, string]);
  const ir = (v: Vista) => setQ({ ver: v }, { replace: true });

  /** Al elegir un día del calendario: se queda en la pestaña si ese día tiene algo suyo; si no, va a la que lo tenga. */
  function elegirDia(d: string) {
    setDia(d);
    const delDia = dias.get(d) ?? [];
    if (vista !== "movimiento" && delDia.some((a) => pestanaDeActividad(a) === vista)) return;
    if (delDia[0]) ir(pestanaDeActividad(delDia[0]));
  }

  return (
    <main className="pagina">
      <Cabecera titulo="Actividad">
        <AccesoCuerpo />
        <CalendarioGeneral dia={dia} onElegir={elegirDia} records={records.porActividad} />
        <Inicial />
      </Cabecera>
      {actividades && <>
        <Subpestanas etiqueta="Actividad" opciones={opciones} valor={vista} onElegir={ir} />
        {vista === "correr" && <Correr actividades={actividades.filter((a) => pestanaDeActividad(a) === "correr")} hoy={hoy} records={records} dia={dia} onTodas={() => setDia(null)} />}
        {vista === "deportes" && <Deportes actividades={actividades.filter((a) => pestanaDeActividad(a) === "deportes")} hoy={hoy} dia={dia} onTodas={() => setDia(null)} />}
        {vista === "movimiento" && <Movimiento hoy={hoy} />}
      </>}
    </main>
  );
}

type Records = ReturnType<typeof recordsCardio>;

function Racha({ actividades, hoy }: { actividades: Actividad[]; hoy: string }) {
  const racha = rachaCardio(new Set(agruparPorDia(actividades).keys()), hoy);
  return racha > 0 ? <p className="cardio-racha sec"><Icono n="llama" />Racha de {racha} {racha === 1 ? "día" : "días"}</p> : null;
}

/** Lista de actividades (o las del día elegido en el calendario). */
function Lista({ actividades, titulo, dia, onTodas, records, vacio }: {
  actividades: Actividad[]; titulo: string; dia: string | null; onTodas: () => void; records?: Records; vacio: string;
}) {
  const lista = dia ? actividades.filter((a) => fechaLocal(new Date(a.inicio)) === dia) : actividades;
  return (
    <section aria-labelledby="lista-actividad">
      <div className="cardio-cab-fila">
        <h2 className="h2" id="lista-actividad">{dia ? largo(dia) : titulo}</h2>
        {dia && <button className="btn btn-sec" onClick={onTodas}>Ver todas</button>}
      </div>
      {lista.length ? (
        <ul className="cardio-lista">
          {lista.map((a) => <li key={a.id}><Fila actividad={a} record={!!records?.porActividad.has(a.id)} /></li>)}
        </ul>
      ) : <p className="vacio-linea"><Icono n={dia ? "calendario" : "ruta"} />{dia ? "Nada este día." : vacio}</p>}
    </section>
  );
}

/** Correr: lo del GPS (carrera y caminata grabadas o importadas), con la semana, su progreso, los récords y la lista. */
function Correr({ actividades, hoy, records, dia, onTodas }: { actividades: Actividad[]; hoy: string; records: Records; dia: string | null; onTodas: () => void }) {
  const semana = semanaCardio(actividades, hoy);
  const semanas = useMemo(() => semanasCardio(actividades, hoy, 12), [actividades, hoy]);
  if (!actividades.length) return <><p className="vacio-linea"><Icono n="ruta" />Aún no has salido a correr.</p><Importar /></>;
  const ritmos = semanas.filter((s) => s.ritmoCarrera !== null)
    .map((s) => ({ x: new Date(`${s.lunes}T12:00:00`).getTime(), y: s.ritmoCarrera! }));
  return (
    <>
      <section aria-labelledby="semana-correr">
        <h2 className="h2" id="semana-correr"><ConPunto texto="Esta semana" /></h2>
        <dl className="tarjeta cardio-cifras cardio-semana">
          <div><dt>Distancia</dt><dd className="num">{numero(semana.distancia / 1000)} <small>km</small></dd></div>
          <div><dt>Tiempo</dt><dd className="num">{duracion(semana.enMovimiento)}</dd></div>
          <div><dt>Desnivel positivo</dt><dd className="num">{numero(semana.desnivel, 0)} <small>m</small></dd></div>
        </dl>
        <Racha actividades={actividades} hoy={hoy} />
      </section>
      <MapaCalor actividades={actividades} />
      <section className="tarjeta modulo-progreso" aria-labelledby="km-semana">
        <h2 className="h2" id="km-semana">Distancia</h2>
        <p className="sec">Por semana, en km</p>
        <GraficaBarras etiqueta="Distancia por semana" fmtY={(n) => numero(n, 0)}
          barras={semanas.map((s) => ({ x: s.lunes, y: s.distancia / 1000, ref: null, clase: "cardio" }))}
          fmtX={(x, i, n) => (i % 3 === (n - 1) % 3 ? corto(x) : null)}
          detalle={(b) => `Semana del ${corto(b.x)}: ${numero(b.y ?? 0)} km`} />
      </section>
      {ritmos.length > 1 && (
        <section className="tarjeta modulo-progreso" aria-labelledby="ritmo-semana">
          <h2 className="h2" id="ritmo-semana">Ritmo de carrera</h2>
          <p className="sec">Media por semana, en min/km</p>
          <GraficaLinea etiqueta="Ritmo medio de carrera por semana" puntos={ritmos} fmtY={(n) => duracion(n)}
            fmtX={(t) => corto(fechaLocal(new Date(t)))} fmtXLargo={(t) => `Semana del ${corto(fechaLocal(new Date(t)))}`} />
        </section>
      )}
      {!!records.actuales.length && (
        <section aria-labelledby="records-cardio">
          <h2 className="h2" id="records-cardio"><ConPunto texto="Récords personales" /></h2>
          {(["carrera", "caminata"] as const).map((deporte) => {
            const marcas = records.actuales.filter((m) => m.deporte === deporte);
            return marcas.length ? <div key={deporte}>
              <h3>{nombreDeporte(deporte)}</h3>
              <ul className="cardio-lista cardio-lista-records">
                {marcas.map((m) => <li key={m.distancia}><Link to={`/cardio/${m.actividadId}`}>
                  <span>{nombreDistancia(m.distancia)}</span><b className="num cardio-record">{duracion(m.segundos)}</b><Icono n="der" />
                </Link></li>)}
              </ul>
            </div> : null;
          })}
        </section>
      )}
      <Lista actividades={actividades} titulo="Salidas" dia={dia} onTodas={onTodas} records={records} vacio="Aún no has salido a correr." />
      <Importar />
    </>
  );
}

/** Importar GPX, TCX o FIT: se usa poco, así que vive en Correr y no en el «+». */
const Importar = () => (
  <Link to="/cardio/importar" className="btn btn-sec btn-ancho correr-importar"><Icono n="descargar" />Importar</Link>
);

/** Deportes: lo apuntado a mano. La semana, los deportes que haces y la lista. */
function Deportes({ actividades, hoy, dia, onTodas }: { actividades: Actividad[]; hoy: string; dia: string | null; onTodas: () => void }) {
  const semana = semanaDeportes(actividades, hoy);
  const hechos = useMemo(() => deportesHechos(actividades, hoy), [actividades, hoy]);
  if (!actividades.length) return <p className="vacio-linea"><Icono n="balon" />Aún no has apuntado ningún deporte.</p>;
  return (
    <>
      <section aria-labelledby="semana-deportes">
        <h2 className="h2" id="semana-deportes"><ConPunto texto="Esta semana" /></h2>
        {/* Dos cifras: «1 h 30 min» no cabe en tres columnas, y el gasto ya está en la barra de Inicio. */}
        <dl className="tarjeta cardio-cifras cardio-cifras-2 cardio-semana">
          <div><dt>{semana.sesiones === 1 ? "Sesión" : "Sesiones"}</dt><dd className="num">{semana.sesiones}</dd></div>
          <div><dt>Tiempo</dt><dd className="num">{semana.tiempo ? duracionCorta(semana.tiempo) : "0"}</dd></div>
        </dl>
        <Racha actividades={actividades} hoy={hoy} />
      </section>
      {!!hechos.length && (
        <section aria-labelledby="tus-deportes">
          <h2 className="h2" id="tus-deportes"><ConPunto texto="Tus deportes" /></h2>
          <ul className="cardio-lista">
            {hechos.map((u) => <li key={u.deporte}><TarjetaDeporte uso={u} actividades={actividades} hoy={hoy} /></li>)}
          </ul>
        </section>
      )}
      <Lista actividades={actividades} titulo="Sesiones" dia={dia} onTodas={onTodas} vacio="Aún no has apuntado ningún deporte." />
    </>
  );
}

function haceDias(t: number, hoy: string) {
  const dia = fechaLocal(new Date(t));
  if (dia === hoy) return "hoy";
  if (dia === sumarDias(hoy, -1)) return "ayer";
  const n = Math.round((new Date(`${hoy}T12:00:00`).getTime() - new Date(`${dia}T12:00:00`).getTime()) / 86_400_000);
  return `hace ${n} días`;
}

/** Un deporte hecho en los últimos 90 días, que abre su página: sesiones y tiempo del último mes, la última vez y, en escalada, el color más difícil del mes. */
function TarjetaDeporte({ uso: u, actividades, hoy }: { uso: UsoDeporte; actividades: Actividad[]; hoy: string }) {
  const desdeMes = sumarDias(hoy, -29);
  const maximo = u.deporte === "bloque" ? colorMaximoDe(actividades.filter((a) => fechaLocal(new Date(a.inicio)) >= desdeMes)) : null;
  const mes = u.sesionesMes
    // El tiempo con espacios duros, para que «1 h 30 min» no se parta junto a la flecha.
    ? `${u.sesionesMes} ${u.sesionesMes === 1 ? "sesión" : "sesiones"} en 30 días · ${duracionCorta(u.tiempoMes).replaceAll(" ", "\u00a0")}`
    : `${u.sesiones} ${u.sesiones === 1 ? "sesión" : "sesiones"} en 90 días`;
  return (
    <Link to={`/cardio/deportes/${u.deporte}`} className="deporte-uso">
      <span className="cardio-miniatura cardio-miniatura-deporte" aria-hidden="true"><IlustracionDeporte deporte={u.deporte} /></span>
      <span className="cardio-fila-texto">
        <b>{nombreDeporte(u.deporte)}</b>
        <span className="sec">{mes}</span>
        <span className="sec">Última, {haceDias(u.ultima, hoy)}</span>
      </span>
      {maximo && <span className="deporte-uso-maximo" title="Color más difícil del mes"><Presa color={maximo} /></span>}
      <Icono n="der" />
    </Link>
  );
}
