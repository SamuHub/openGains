import {
  agruparPorDia, fechaLocal, finDeMes, numero, otroMes, recordsCardio, semanasDelMes, sumarDias,
  type Actividad, type Sesion,
} from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router";
import { actividadesEntre } from "../cardio/datos";
import { duracionCorta, ICONO_DEPORTE, nombreActividad } from "../cardio/formato";
import { db } from "../db/db";
import { useEstado } from "../estado";
import { AlturaSuave } from "./AlturaSuave";
import { Cambio } from "./Cambio";
import { Hoja } from "./Hoja";
import { Icono } from "./Icono";
import { curva } from "./movimiento";

const DIAS = ["l", "m", "x", "j", "v", "s", "d"];
const fechaLarga = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const nombreMes = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" });
const fecha = (dia: string) => new Date(`${dia}T12:00:00`);
const medianoche = (dia: string) => new Date(`${dia}T00:00:00`).getTime();

interface Props {
  dia?: string | null;
  onElegir?: (dia: string) => void;
  records?: ReadonlyMap<string, unknown>;
}

/**
 * Acceso de cabecera y hoja común de las cuatro secciones. Marca el Gym (día relleno en rojo) y la Actividad (relleno de
 * tinta, o rojo si ese día también hubo gym, con el icono del deporte); la comida no sale.
 */
export function CalendarioGeneral({ dia, onElegir, records }: Props) {
  const { perfilId } = useEstado();
  const hoy = fechaLocal();
  const [abierta, setAbierta] = useState(false);
  const [mes, setMes] = useState(hoy);
  const [elegido, setElegido] = useState<string>();
  const [sentido, setSentido] = useState<-1 | 0 | 1>(0);
  const cerrar = useCallback(() => setAbierta(false), []);
  const reducir = useReducedMotion();

  function abrir() {
    setMes(dia && dia <= hoy ? dia : hoy);
    setElegido(undefined);
    setSentido(0);
    setAbierta(true);
  }

  function cambiarMes(paso: -1 | 1) {
    setMes(otroMes(mes, paso));
    setElegido(undefined);
    setSentido(paso);
  }

  return (
    <>
      <button type="button" className="icono-btn calendario-acceso" aria-label="Calendario" aria-haspopup="dialog" onClick={abrir}>
        <Icono n="calendario" />
      </button>
      <Hoja abierta={abierta} onCerrar={cerrar} titulo="Calendario" className="hoja-calendario" conCerrar>
        <div className="calendario-cab">
          <button type="button" className="icono-btn calendario-acceso" aria-label="Mes anterior" onClick={() => cambiarMes(-1)}><Icono n="izq" /></button>
          <h3 aria-live="polite">{nombreMes.format(fecha(mes))}</h3>
          <button type="button" className="icono-btn calendario-acceso" aria-label="Mes siguiente" disabled={otroMes(mes, 1) > hoy}
            onClick={() => cambiarMes(1)}><Icono n="der" /></button>
        </div>
        {abierta && (
          // El mes siempre tiene seis filas; lo que cambia de alto es el resumen del día, y la caja lo sigue sin saltos.
          <AlturaSuave>
            <Cambio clave={`${perfilId}:${mes.slice(0, 7)}`} sentido={reducir ? 0 : sentido} className="calendario-cambio">
              <Mes perfilId={perfilId} mes={mes} hoy={hoy} elegido={elegido} cerrar={cerrar} records={records} elegir={(d) => {
                setElegido(d);
                onElegir?.(d);
              }} />
            </Cambio>
          </AlturaSuave>
        )}
      </Hoja>
    </>
  );
}

/** Semanas del mes, siempre seis (con filas vacías al final): así el calendario no cambia de alto al pasar de mes. */
function seisSemanas(mes: string) {
  const semanas = semanasDelMes(mes);
  while (semanas.length < 6) semanas.push(Array<string | null>(7).fill(null));
  return semanas;
}

function Mes({ perfilId, mes, hoy, elegido, elegir, cerrar, records }: {
  perfilId: string; mes: string; hoy: string; elegido?: string; elegir: (dia: string) => void;
  cerrar: () => void; records?: Props["records"];
}) {
  const { fin, dias } = finDeMes(mes);
  const desde = medianoche(`${mes.slice(0, 7)}-01`);
  const hasta = medianoche(sumarDias(fin, 1));
  const gym = useLiveQuery(() => db.sesiones.where("[perfilId+inicio]")
    .between([perfilId, desde], [perfilId, hasta], true, false).reverse()
    .filter((s) => !s.borrado && s.estado === "terminada").toArray(), [perfilId, desde, hasta]);
  const cardio = useLiveQuery(() => actividadesEntre(perfilId, desde, hasta), [perfilId, desde, hasta]);
  const gymPorDia = useMemo(() => agruparPorDia(gym ?? []), [gym]);
  const cardioPorDia = useMemo(() => agruparPorDia(cardio ?? []), [cardio]);
  const pendiente = !gym || !cardio;

  return (
    <>
      <table className="calendario-mes" aria-busy={pendiente}>
        <thead><tr>{DIAS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {seisSemanas(mes).map((semana, i) => <tr key={i}>{semana.map((d, j) => {
            if (!d) return <td key={j} />;
            const sesiones = gymPorDia.get(d)?.length ?? 0;
            const delDia = cardioPorDia.get(d) ?? [];
            const marcas = [
              sesiones > 0 && `Gym, ${sesiones} ${sesiones === 1 ? "sesión" : "sesiones"}`,
              delDia.length > 0 && `Actividad: ${delDia.map(nombreActividad).join(", ")}`,
            ].filter(Boolean);
            const relleno = sesiones ? " tira-semana-entreno" : delDia.length ? " calendario-con-actividad" : "";
            // El icono es el de la primera actividad del día (la lista va en orden de inicio).
            const primera = delDia[0];
            return (
              <td key={d}>
                <button type="button" className={`calendario-dia${relleno}`}
                  aria-label={[fechaLarga.format(fecha(d)), ...marcas].join(", ")} aria-current={d === hoy ? "date" : undefined}
                  aria-pressed={d === elegido} disabled={d > hoy} onClick={() => elegir(d)}>
                  <b className="num" aria-hidden="true">{Number(d.slice(8))}</b>
                  <span className="calendario-marcas" aria-hidden="true">
                    {primera && <Icono n={ICONO_DEPORTE[primera.deporte]} tam={12} className="calendario-icono" />}
                  </span>
                </button>
              </td>
            );
          })}</tr>)}
        </tbody>
      </table>
      <ul className="calendario-leyenda" role="list">
        <li className="ley-item"><span className="tira-semana-entreno calendario-gym" aria-hidden="true" />Gym</li>
        <li className="ley-item"><span className="calendario-con-actividad calendario-gym" aria-hidden="true" />Actividad</li>
      </ul>
      <div className="calendario-resumen-sitio">
        <AnimatePresence mode="popLayout" initial={false}>
          {elegido && <ResumenDia key={elegido} dia={elegido} perfilId={perfilId} cerrar={cerrar} pendiente={pendiente}
            sesiones={gymPorDia.get(elegido)} actividades={cardioPorDia.get(elegido)} records={records} />}
        </AnimatePresence>
      </div>
    </>
  );
}

function ResumenDia({ dia, perfilId, sesiones = [], actividades, records, pendiente, cerrar }: {
  dia: string; perfilId: string; sesiones?: Sesion[];
  actividades?: Actividad[]; records?: Props["records"]; pendiente: boolean; cerrar: () => void;
}) {
  const reducir = useReducedMotion();
  const hayMarcas = actividades?.some((a) => a.mejoresMarcas.length);
  const anteriores = useLiveQuery(async () => {
    if (records || !hayMarcas) return undefined;
    // Un récord del día se compara con las marcas previas del perfil, también fuera de este mes.
    const hasta = medianoche(sumarDias(dia, 1));
    const conMarcas = await db.actividades.where("[perfilId+inicio]")
      .between([perfilId, -Infinity], [perfilId, hasta], true, false)
      .filter((a) => !a.borrado && a.mejoresMarcas.length > 0).toArray();
    return recordsCardio(conMarcas).porActividad;
  }, [records, hayMarcas, perfilId, dia]);
  const marcas = records ?? anteriores;
  const sesion = sesiones[0];

  // Un día sustituye al anterior con un fundido corto y 6 px de subida; el alto lo sigue AlturaSuave.
  return (
    <motion.section className="calendario-resumen" aria-label={fechaLarga.format(fecha(dia))}
      initial={{ opacity: 0, y: reducir ? 0 : 6 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: curva.salida, delay: 0.04 } }}
      exit={{ opacity: 0, transition: { duration: 0.12, ease: curva.salida } }}>
      <h4>{fechaLarga.format(fecha(dia))}</h4>
      <div aria-busy={pendiente}>
        {sesion && <div className="calendario-fila">
          <b>Gym</b>
          <Link to={`/historial/${sesion.id}`} onClick={cerrar}>{sesiones.length === 1 ? sesion.nombre : `${sesiones.length} sesiones`}</Link>
        </div>}
        {actividades?.length ? <div className="calendario-fila">
          <b>Actividad</b>
          <div className="calendario-actividades">
            {actividades.map((a) => <Link key={a.id} to={`/cardio/${a.id}`} onClick={cerrar}>
              {nombreActividad(a)} · {a.fuente === "manual" ? duracionCorta(a.enMovimiento) : `${numero(a.distancia / 1000)} km`}
              {marcas?.has(a.id) && <small className="cardio-record">Récord</small>}
            </Link>)}
          </div>
        </div> : null}
        {!pendiente && !sesion && !actividades?.length && <p className="sec">Sin registros.</p>}
      </div>
    </motion.section>
  );
}
