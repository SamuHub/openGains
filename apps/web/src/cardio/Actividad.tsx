import {
  cortesDeRuta, decodificarTrazado, DEPORTES_MANUALES, duracion, editarActividadManual, esDeporteManual, fechaLocal, musculosDeDeportes,
  NOMBRE_INTENSIDAD, numero, perfilDeRuta,
  recordsCardio, resumirActividad, tieneDetalle, type Actividad as TActividad, type DeporteManual, type Parcial,
} from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { db } from "../db/db";
import { useEstado } from "../estado";
import { sincronizar } from "../sync/sync";
import { Cuerpo, regionesDeDeportes } from "../ui/Cuerpo";
import { GraficaLinea } from "../ui/GraficaLinea";
import { Hoja } from "../ui/Hoja";
import { ConPunto } from "../ui/Cabecera";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { MapaRuta } from "./Mapa";
import { useActividades } from "./datos";
import { CamposDeporte, valoresValidos, type ValoresDeporte } from "./Deporte";
import { FichaDetalle } from "./Detalles";
import { duracionCorta, nombreDeporte, nombreDistancia } from "./formato";
import { IlustracionDeporte } from "./Ilustracion";

const distancia = (m: number) => `${numero(m / 1000, 1)} km`;
const ritmo = (s: number) => `${duracion(s)} /km`;
const altura = (m: number) => `${numero(m, 0)} m`;

export function Actividad() {
  const { id = "" } = useParams();
  const { perfilId } = useEstado();
  const volver = useVolver("/cardio");
  return <Detalle key={id} id={id} perfilId={perfilId} volver={volver} />;
}

function Detalle({ id, perfilId, volver }: { id: string; perfilId: string; volver: () => void }) {
  const [indice, setIndice] = useState<number | null>(null);
  const actividades = useActividades(perfilId);
  const records = useMemo(() => recordsCardio(actividades ?? []).porActividad.get(id), [actividades, id]);
  const datos = useLiveQuery(async () => {
    const [a, t] = await Promise.all([db.actividades.get(id), db.trazados.get(id)]);
    return a && !a.borrado && a.perfilId === perfilId ? { actividad: a, trazado: t && !t.borrado && t.perfilId === perfilId ? t : null } : null;
  }, [id, perfilId]);
  const ruta = useMemo(() => {
    if (!datos?.trazado) return null;
    try {
      const { puntos, huecos } = decodificarTrazado(datos.trazado.puntos);
      const resumen = resumirActividad(puntos, { pausas: huecos });
      if (!resumen) return null;
      const muestras = perfilDeRuta(resumen);
      return {
        puntos: resumen.puntos, cortes: cortesDeRuta(resumen.puntos, huecos), muestras,
        ritmos: muestras.map((m) => ({ x: m.metros, y: Math.round(m.ritmo) })),
        altitudes: muestras.every((m) => m.altitud !== null) ? muestras.map((m) => ({ x: m.metros, y: m.altitud! })) : [],
      };
    } catch { return null; }
  }, [datos?.trazado]);

  if (datos === undefined) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  if (datos === null) return <main className="pagina"><p>Esta actividad ya no existe.</p><Link to="/cardio">Volver a Actividad</Link></main>;
  const { actividad: a } = datos;
  const cuando = new Date(a.inicio).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" }).replace(".", "");
  if (esDeporteManual(a.deporte)) return <DetalleDeporte actividad={a} deporte={a.deporte} volver={volver} />;
  const nombre = nombreDeporte(a.deporte);
  const seleccion = { indice, cambiar: setIndice };
  const principales = [
    ["Distancia", numero(a.distancia / 1000), "km"],
    ["En movimiento", duracion(a.enMovimiento), ""],
    ["Ritmo medio", a.distancia ? duracion(a.enMovimiento * 1000 / a.distancia) : "—", "/km"],
  ];
  const otras = [
    ["Tiempo total", duracion(a.duracion), ""],
    ["Desnivel positivo", numero(a.desnivel, 0), "m"],
    ...(a.kcal === null ? [] : [["Energía estimada", numero(a.kcal, 0), "kcal"]]),
  ];
  return (
    <main className="pagina actividad">
      <div className={`actividad-mapa${ruta ? "" : " actividad-banda"}`}>
        {ruta ? <MapaRuta puntos={ruta.puntos} cortes={ruta.cortes} alto={300} cursor={indice === null ? undefined : ruta.muestras[indice]?.punto} etiqueta={`Mapa de la ruta de la ${nombre.toLowerCase()}`} />
          : <IlustracionDeporte deporte={a.deporte} />}
        <button className="icono-btn boton-flotante" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
      </div>
      <section className="tarjeta actividad-tarjeta" aria-labelledby="actividad-titulo">
        <h1 id="actividad-titulo" className="titulo-detalle"><ConPunto texto={a.nota.trim() || nombre} /></h1>
        <p className="sec actividad-cuando">{`${nombre} del ${cuando}`}</p>
        <dl className="cardio-cifras">
          {principales.map(([etiqueta, valor, unidad]) => <div key={etiqueta}><dd className="num">{valor} <small>{unidad}</small></dd><dt>{etiqueta}</dt></div>)}
        </dl>
        <dl className="actividad-datos">
          {otras.map(([etiqueta, valor, unidad]) => <div key={etiqueta}><dt>{etiqueta}</dt><dd className="num">{valor} <small>{unidad}</small></dd></div>)}
        </dl>
      </section>
      {ruta && ruta.muestras.length > 1 && (
        <section className="tarjeta cardio-modulo">
          <h2 className="h2"><ConPunto texto="Perfil de la actividad" /></h2>
          <div className="cardio-ritmo">
            <h3>Ritmo <small className="sec">min/km</small></h3>
            <GraficaLinea puntos={ruta.ritmos} etiqueta="Ritmo" fmtY={duracion} fmtX={distancia} fmtXLargo={distancia} alto={150} seleccion={seleccion} />
          </div>
          {ruta.altitudes.length > 1 && (
            <div>
              <h3>Altitud</h3>
              <GraficaLinea puntos={ruta.altitudes} etiqueta="Altitud" fmtY={altura} fmtX={distancia} fmtXLargo={distancia} alto={150} seleccion={seleccion} />
            </div>
          )}
        </section>
      )}
      {!!a.parciales.length && <Parciales parciales={a.parciales} />}
      {!!a.mejoresMarcas.length && (
        <section className="tarjeta cardio-modulo">
          <h2 className="h2"><ConPunto texto="Mejores marcas" /></h2>
          <dl className="cardio-marcas">
            {a.mejoresMarcas.map((m) => <div key={m.distancia}><dt>{nombreDistancia(m.distancia)}</dt><dd className="num">{records?.has(m.distancia) && <small className="cardio-record">Récord </small>}{duracion(m.segundos)}</dd></div>)}
          </dl>
        </section>
      )}
      <Eliminar actividad={a} />
    </main>
  );
}

/** Deporte registrado a mano: sin mapa ni gráficas; tiempo, intensidad, gasto y músculos (rayados, como en el mapa del gym). */
function DetalleDeporte({ actividad: a, deporte, volver }: { actividad: TActividad; deporte: DeporteManual; volver: () => void }) {
  const { catalogo } = useEstado();
  const tax = catalogo.taxonomia;
  const ficha = DEPORTES_MANUALES[deporte];
  const otro = deporte === "otro";
  const nombre = otro ? "Actividad" : ficha.nombre;
  const cuando = new Date(a.inicio).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" }).replace(".", "");
  const rayado = regionesDeDeportes(musculosDeDeportes([a]), tax);
  const musculo = (m: string) => tax.musculos[m]?.nombre.split(" (")[0] ?? m;
  return (
    <main className="pagina actividad">
      <div className="actividad-mapa actividad-banda">
        <IlustracionDeporte deporte={deporte} />
        <button className="icono-btn boton-flotante" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
      </div>
      <section className="tarjeta actividad-tarjeta" aria-labelledby="actividad-titulo">
        <div className="detalle-cab actividad-cab">
          <h1 id="actividad-titulo" className="titulo-detalle"><ConPunto texto={a.nota.trim() || nombre} /></h1>
          <Editar actividad={a} deporte={deporte} />
        </div>
        <p className="sec actividad-cuando">{`${nombre} del ${cuando}${otro ? "" : `. Intensidad ${NOMBRE_INTENSIDAD[a.intensidad ?? 2].toLowerCase()}`}`}</p>
        <dl className="cardio-cifras cardio-cifras-2">
          <div><dd className="num">{duracionCorta(a.duracion)}</dd><dt>Tiempo</dt></div>
          <div><dd className="num">{a.kcal === null ? "—" : numero(a.kcal, 0)} <small>{a.kcal === null ? "" : "kcal"}</small></dd><dt>{otro ? "Energía" : "Energía estimada"}</dt></div>
        </dl>
      </section>
      {tieneDetalle(deporte) && <FichaDetalle actividad={a} deporte={deporte} />}
      {!otro && <section className="tarjeta cardio-modulo" aria-labelledby="actividad-musculos">
        <h2 className="h2" id="actividad-musculos"><ConPunto texto="Músculos" /></h2>
        <div className="actividad-cuerpo">
          <Cuerpo deporte={rayado} ancho={72} etiqueta={`Músculos que trabaja ${nombre.toLowerCase()}`} />
          <ul>
            {ficha.principales.map((m) => <li key={m}><span className="muestra-rayado" aria-hidden="true" />{musculo(m)}</li>)}
            {ficha.secundarios.map((m) => <li key={m} className="sec"><span className="muestra-rayado muestra-rayado-suave" aria-hidden="true" />{musculo(m)}</li>)}
          </ul>
        </div>
      </section>}
      <Eliminar actividad={a} />
    </main>
  );
}

/** Editar una actividad a mano: día, minutos, intensidad y, en «Otra», nombre y kcal. */
function Editar({ actividad: a, deporte }: { actividad: TActividad; deporte: DeporteManual }) {
  const { ajustes } = useEstado();
  const [valores, setValores] = useState<ValoresDeporte | null>(null);
  const hoy = fechaLocal();
  const abrir = () => setValores({
    minutos: String(Math.round(a.duracion / 60)), intensidad: a.intensidad ?? 2, dia: fechaLocal(new Date(a.inicio)),
    nombre: a.nota, kcal: a.kcal === null ? "" : String(a.kcal),
  });

  async function guardar() {
    if (!valores || !valoresValidos(deporte, valores, hoy)) return;
    const n = (t: string) => Number(t.replace(",", "."));
    const cambios = editarActividadManual(a, {
      dia: valores.dia, minutos: n(valores.minutos), intensidad: valores.intensidad,
      ...(deporte === "otro" ? { nota: valores.nombre, kcal: n(valores.kcal) } : {}),
    }, ajustes.pesoCorporal, Date.now());
    await db.actividades.update(a.id, cambios);
    void sincronizar();
    setValores(null);
  }

  return (
    <>
      <button className="icono-btn" aria-label="Editar actividad" onClick={abrir}><Icono n="editar" /></button>
      <Hoja abierta={valores !== null} onCerrar={() => setValores(null)} titulo="Editar actividad">
        {valores && (
          <div className="form">
            <CamposDeporte deporte={deporte} valores={valores} onCambiar={setValores} hoy={hoy} />
            <button className="btn btn-primario btn-ancho" disabled={!valoresValidos(deporte, valores, hoy)} onClick={guardar}>Guardar</button>
          </div>
        )}
      </Hoja>
    </>
  );
}

function Eliminar({ actividad: a }: { actividad: TActividad }) {
  const [abierta, setAbierta] = useState(false);
  const nav = useNavigate();
  async function eliminar() {
    const ahora = Date.now();
    await db.transaction("rw", [db.actividades, db.trazados], async () => {
      await db.actividades.update(a.id, { borrado: 1, actualizado: ahora });
      if (await db.trazados.get(a.id)) await db.trazados.update(a.id, { borrado: 1, actualizado: ahora });
    });
    void sincronizar();
    nav("/cardio", { replace: true });
  }
  return (
    <>
      <button className="btn btn-texto peligro actividad-eliminar" onClick={() => setAbierta(true)}><Icono n="papelera" tam={18} />Eliminar actividad</button>
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="¿Eliminar esta actividad?">
        <p>Se borrará del historial{a.mejoresMarcas.length ? " y de tus récords" : ""}.</p>
        <button className="btn btn-peligro btn-ancho" onClick={eliminar}>Eliminar actividad</button>
        <button className="btn btn-sec btn-ancho" onClick={() => setAbierta(false)}>Cancelar</button>
      </Hoja>
    </>
  );
}

function Parciales({ parciales }: { parciales: Parcial[] }) {
  const completos = parciales.filter((p) => p.metros === 1000);
  const orden = [...completos].sort((a, b) => a.ritmo - b.ritmo);
  const rapido = orden[0], lento = orden.at(-1);
  const diferencia = (lento?.ritmo ?? 0) - (rapido?.ritmo ?? 0);
  return (
    <section className="tarjeta cardio-modulo">
      <h2 className="h2"><ConPunto texto="Parciales" /></h2>
      <ol className="cardio-parciales">
        {parciales.map((p) => {
          const proporcion = diferencia ? Math.max(0, Math.min(1, (lento!.ritmo - p.ritmo) / diferencia)) : 0.5;
          return (
            <li key={p.km}>
              <span>{p.metros === 1000 ? `Km ${p.km}` : `${numero(p.metros, 0)} m`}</span>
              <span className="cardio-carril" aria-hidden="true"><span style={{ width: `${25 + proporcion * 75}%`, background: `var(--rampa-${Math.round(proporcion * 4) + 1})` }} /></span>
              <b className="num">{ritmo(p.ritmo)}</b>
              {diferencia > 0 && (p === rapido || p === lento) && <small>{p === rapido ? "Más rápido" : "Más lento"}</small>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
