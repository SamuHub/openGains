import { useConPeso } from "../lib/peso";
import {
  acumular, ascensoLiga, type Bloque, calcularRecords, duracion, type Ejercicio, estadoLiga, metaRecord, nombreRango, numero, type Objetivo, parsear, previoPara, recordsDeSerie,
  type Registro, type Serie, type Sesion, type TipoRecord, type TipoSerie, totales, e1rm,
} from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { BarraDescanso, BarraDescansosPareja, useAvisoFin, useRestante } from "./Descanso";
import { HojaPersonas } from "../ui/Personas";
import { Ascenso, type DatosAscenso } from "./ligas/Ascenso";
import { Casco, faltaCorta, faltaLarga, usePersonaLiga } from "./ligas/datos";
import { HojaLiga } from "./ligas/HojaLiga";
import { casco } from "./ligas/taller";
import { ListaEjercicios, Miniatura } from "./ListaEjercicios";
import { AJUSTES, type Campo, Teclado } from "../ui/Teclado";
import { cargarPareja, cargarSesion, claveTarjeta, historialCompleto, prefDe, seriesAnteriores, type SesionCargada } from "../db/acciones";
import {
  anadirCara, anadirEjercicios, anadirPareja, anadirSerie, apuntarNotaEjercicio, cambiarPorLados, cambiarTipoSerie, cerrarCorreccion, desmarcarSerie, editarSesion,
  eliminarEntreno, empezarCrono, escribirSerie, fijarDescanso, marcarSerie, moverEjercicio, quitarEjercicio, quitarPareja, quitarSerie,
  sustituirEjercicio, terminarCrono, terminarEntreno,
} from "../db/entreno";
import { type Ajustes, db } from "../db/db";
import { sincronizar } from "../sync/sync";
import { useEstado } from "../estado";
import { mantenerPantalla, pedirPersistencia, sonarAviso, sonarFinDescanso, vibrar } from "../lib/dispositivo";
import { useAvisos, useRetirarDeshacer } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { curva, transicion } from "../ui/movimiento";

// ------------------------------------------------------------------------------ campos por tipo de registro

export const CAMPOS: Record<Registro, { campo: Campo; titulo: string }[]> = {
  peso_reps: [{ campo: "kg", titulo: "kg" }, { campo: "reps", titulo: "Reps" }],
  lastre: [{ campo: "kg", titulo: "+kg" }, { campo: "reps", titulo: "Reps" }],
  asistencia: [{ campo: "kg", titulo: "−kg" }, { campo: "reps", titulo: "Reps" }],
  reps: [{ campo: "reps", titulo: "Reps" }],
  tiempo: [{ campo: "segundos", titulo: "Tiempo" }],
  distancia_tiempo: [{ campo: "metros", titulo: "km" }, { campo: "segundos", titulo: "Tiempo" }],
};

/** Campos de una fila: por tipo de registro, o respiraciones en los de movilidad de antes que se medían así. */
export function camposDe(e: Pick<Ejercicio, "registro">, b?: Pick<Bloque, "medida"> | null) {
  return b?.medida === "respiraciones" && e.registro === "tiempo" ? [{ campo: "respiraciones" as Campo, titulo: "Resp." }] : CAMPOS[e.registro];
}

const TIPOS: { tipo: TipoSerie; letra: string; nombre: string; ayuda: string }[] = [
  { tipo: "calentamiento", letra: "C", nombre: "Calentamiento", ayuda: "No cuenta para el volumen ni los récords" },
  { tipo: "normal", letra: "", nombre: "Normal", ayuda: "Serie efectiva" },
  { tipo: "aproximacion", letra: "A", nombre: "Aproximación", ayuda: "Subiendo hacia el peso de trabajo" },
  { tipo: "drop", letra: "D", nombre: "Drop set", ayuda: "Bajas el peso y sigues sin descanso" },
  { tipo: "fallo", letra: "F", nombre: "Al fallo", ayuda: "Hasta no poder hacer otra repetición" },
  { tipo: "rest_pause", letra: "R", nombre: "Rest-pause", ayuda: "Pausas cortas dentro de la serie" },
];
const LETRA = Object.fromEntries(TIPOS.map((t) => [t.tipo, t.letra]));

/** Valor visible de un campo (km se guardan en metros). */
type Valores = { kg: number | null; reps: number | null; segundos: number | null; metros: number | null; respiraciones?: number | null };
const valorCampo = (v: Valores, c: Campo) =>
  c === "metros" ? (v.metros == null ? null : v.metros / 1000) : (v[c] ?? null);
const mostrar = (n: number | null, c: Campo) => (n == null ? "" : c === "segundos" ? duracion(n) : numero(n));

/** Una serie en corto. `unidad` pone la de los kilos cuando no hay una columna que la diga. */
export function textoSerie(s: Valores, r: Registro, unidad = ""): string {
  if (r === "tiempo" && s.respiraciones && !s.segundos) return `${s.respiraciones} resp.`;
  switch (r) {
    case "peso_reps": return `${numero(s.kg ?? 0)}${unidad} × ${s.reps ?? 0}`;
    case "lastre": return s.kg ? `+${numero(s.kg)}${unidad} × ${s.reps ?? 0}` : `${s.reps ?? 0} reps`;
    case "asistencia": return `−${numero(s.kg ?? 0)}${unidad} × ${s.reps ?? 0}`;
    case "reps": return `${s.reps ?? 0} reps`;
    case "tiempo": return duracion(s.segundos ?? 0);
    case "distancia_tiempo": return `${numero((s.metros ?? 0) / 1000)} km en ${duracion(s.segundos ?? 0)}`;
  }
}

/** «Anterior» con lo que hay que superar tachado y, arriba a su derecha, lo que hace falta para el récord. */
function AnteriorConMeta({ texto, meta, registro }: { texto: string; meta: number; registro: Registro }) {
  // Se tacha el último número: las repeticiones o, por tiempo, la duración.
  const [, antes = "", cifra = texto, despues = ""] = /^(.*?)([\d:]+)(\D*)$/.exec(texto) ?? [];
  const m = registro === "tiempo" ? duracion(meta) : String(meta);
  return (
    <>
      <span aria-hidden="true">{antes}<s>{cifra}</s><b>{m}</b>{despues}</span>
      <span className="solo-lector">{texto}. Con {m}{registro === "tiempo" ? "" : " repeticiones"} haces récord.</span>
    </>
  );
}

/**
 * Valor fantasma de una serie: lo de la última vez en esa posición; si no hay historial,
 * lo de la serie anterior de esta misma sesión (así también el primer día se apunta con un toque).
 */
/** Lo de la última sesión en la misma posición (solo historial). */
export function anteriorDe(series: Serie[], i: number, anteriores: Serie[]): ReturnType<typeof previoPara> {
  const s = series[i];
  if (!s) return null;
  const mismoTipo = (x: Serie) => (x.tipo === "calentamiento") === (s.tipo === "calentamiento");
  return previoPara(anteriores, s.tipo, series.slice(0, i).filter(mismoTipo).length);
}

export function fantasmaDe(series: Serie[], i: number, anteriores: Serie[], objetivo?: Objetivo | null): ReturnType<typeof previoPara> {
  const s = series[i];
  if (!s) return null;
  const mismoTipo = (x: Serie) => (x.tipo === "calentamiento") === (s.tipo === "calentamiento");
  const previo = anteriorDe(series, i, anteriores);
  if (previo) return previo;
  // Serie de arriba con valores escritos a mano en esta sesión
  for (let j = i - 1; j >= 0; j--) {
    const x = series[j]!;
    if (!mismoTipo(x)) continue;
    if ((x.kg ?? x.reps ?? x.segundos ?? x.metros ?? x.respiraciones) != null)
      return { kg: x.kg, reps: x.reps, segundos: x.segundos, metros: x.metros, respiraciones: x.respiraciones ?? null, tipo: x.tipo };
  }
  // Objetivo de la rutina
  if (objetivo && s.tipo !== "calentamiento" && (objetivo.kg ?? objetivo.repsMin ?? objetivo.segundos) != null)
    return { kg: objetivo.kg, reps: objetivo.repsMin, segundos: objetivo.segundos, metros: null, tipo: s.tipo };
  return null;
}


const MENSAJE_RECORD: Record<TipoRecord, string> = {
  pesoMax: "Peso máximo", e1rm: "Mejor 1RM estimado", repsConPeso: "Récord de reps", rm: "Récord de RM",
};

export interface Foco { serieId: string; campo: Campo; nuevo: boolean }
/** Aviso de arriba: un récord, una división nueva (con su casco) o las dos cosas. */
interface Record_ { nombre: string; tipos: TipoRecord[]; marca: string; e1rm: number | null; persona?: string; liga?: { de: number | null; a: number } }
/** Rangos ya celebrados en cada entreno y ejercicio: desmarcar y volver a marcar no repite la fiesta. */
const celebrados = new Set<string>();

/** Participante del entreno: en solitario hay uno; en Modo Pareja, dos (cada uno con su sesión). */
interface Persona { perfilId: string; nombre: string; ajustes: Ajustes; datos: SesionCargada; n: 1 | 2 }

const personaDeSerie = (personas: Persona[], serieId: string) =>
  personas.find((p) => p.datos.bloques.some((b) => (p.datos.porBloque.get(b.id) ?? []).some((s) => s.id === serieId)));

// ------------------------------------------------------------------------------ página

export function Entreno() {
  const { id = "" } = useParams();
  const { perfilId, catalogo, ajustes } = useEstado();
  const nav = useNavigate();
  const avisar = useAvisos();
  const retirarDeshacer = useRetirarDeshacer(); // cerrado el entreno, deshacer traería de vuelta lo descartado
  const datos = useLiveQuery(() => cargarSesion(id), [id]);
  // La pareja solo se carga en el entreno en curso: después, cada uno corrige su propio entreno.
  const pareja = useLiveQuery(async () => (datos?.sesion.estado === "activa" ? cargarPareja(datos.sesion) : null), [datos]);
  const nombrePropio = useLiveQuery(async () => (datos ? (await db.perfiles.get(datos.sesion.perfilId))?.nombre ?? "" : ""), [datos?.sesion.perfilId]);
  const [foco, setFoco] = useState<Foco | null>(null);
  const [record, setRecord] = useState<Record_ | null>(null);
  /** Ascensos por enseñar, de uno en uno: una cuenta atrás puede acabar y subir otra liga con la forja abierta. */
  const [ascensos, setAscensos] = useState<DatosAscenso[]>([]);
  const [hoja, setHoja] = useState<null | "anadir" | "terminar" | "sesion" | "renombrar" | "nota" | "pareja">(null);
  const [sustituir, setSustituir] = useState<Bloque | null>(null);
  const activa = datos?.sesion.estado === "activa";

  // Desde el historial se llega con la serie que se va a corregir. El teclado espera a que acabe la transición, para
  // que la fila quede a la vista, y solo se abre esa vez: al volver atrás a esta pantalla, no.
  const pedido = (useLocation().state as { foco?: Foco } | null)?.foco;
  const cargado = !!datos;
  useEffect(() => {
    if (!pedido || !cargado) return;
    const t = setTimeout(() => {
      window.history.replaceState({ ...window.history.state, usr: null }, "");
      setFoco(pedido);
    }, 450);
    return () => clearTimeout(t);
  }, [pedido, cargado]);

  useEffect(() => {
    if (!activa) return;
    mantenerPantalla(true);
    void (async () => {
      if (!(await db.meta.get("persistenciaPedida"))) {
        const ok = await pedirPersistencia();
        await db.meta.put({ clave: "persistenciaPedida", valor: ok });
      }
    })();
    return () => mantenerPantalla(false);
  }, [activa]);

  useEffect(() => {
    if (!record) return;
    const t = setTimeout(() => setRecord(null), 4500);
    return () => clearTimeout(t);
  }, [record]);

  const ascenso = ascensos[0];
  if (datos === undefined || (datos?.sesion.parejaId && datos.sesion.estado === "activa" && pareja === undefined)) {
    return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  }
  if (datos === null) {
    return <main className="pagina"><p>Este entreno ya no existe.</p><button className="btn btn-sec" onClick={() => nav("/")}>Ir a inicio</button></main>;
  }
  const { sesion } = datos;
  const personas: Persona[] = [{ perfilId: sesion.perfilId, nombre: nombrePropio ?? "", ajustes, datos, n: 1 }];
  if (pareja) personas.push({ perfilId: pareja.datos.sesion.perfilId, nombre: pareja.nombre, ajustes: pareja.ajustes, datos: pareja.datos, n: 2 });
  const enPareja = personas.length > 1;

  // Tarjetas: en pareja, los bloques de los dos participantes con la misma clave forman una tarjeta de dos caras.
  const porClave = new Map<string, { orden: number; caras: (Bloque | null)[] }>();
  personas.forEach((p, i) => p.datos.bloques.forEach((b) => {
    const k = claveTarjeta(b);
    const t = porClave.get(k) ?? { orden: b.orden, caras: personas.map(() => null) };
    t.caras[i] = b;
    t.orden = Math.min(t.orden, b.orden);
    porClave.set(k, t);
  }));
  const tarjetas = [...porClave.entries()].sort((a, b) => a[1].orden - b[1].orden || a[0].localeCompare(b[0]));

  const terminar = async () => {
    retirarDeshacer();
    const guardada = await terminarEntreno(sesion.id);
    void sincronizar(); // sube el entreno y entrega su parte a la pareja, si hay conexión
    nav(guardada ? `/resumen/${guardada}` : "/", { replace: true });
  };
  const eliminar = async () => {
    retirarDeshacer();
    await eliminarEntreno(sesion.id);
    avisar({ texto: activa ? "Entreno descartado." : "Entreno eliminado." });
    nav(activa ? "/" : "/gym?ver=rutinas", { replace: true });
  };
  const cerrar = async () => {
    retirarDeshacer();
    await cerrarCorreccion(sesion.id);
    void sincronizar();
    nav(`/historial/${sesion.id}`);
  };
  const contar = (hecha: boolean) => personas.reduce((n, p) => n + p.datos.bloques.reduce((m, b) =>
    m + (p.datos.porBloque.get(b.id) ?? []).filter((s) => (s.hecha === 1) === hecha).length, 0), 0);
  const pendientes = contar(false);
  const hechas = contar(true);

  return (
    <div className={`entreno ${foco ? "con-teclado" : ""}`}>
      <header className="cab-entreno">
        <div className="cab-fila">
          <button className="icono-btn" onClick={() => nav(activa ? "/" : `/historial/${sesion.id}`)} aria-label={activa ? "Minimizar entreno" : "Volver"}>
            <Icono n={activa ? "abajo" : "izq"} />
          </button>
          <div className="crece cab-titulo">
            <h1><button onClick={() => setHoja("sesion")} aria-haspopup="dialog">{sesion.nombre}</button></h1>
            {activa ? <Cronometro desde={sesion.inicio} /> : <span className="sec">{new Date(sesion.inicio).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}</span>}
          </div>
          {foco && activa && personas.map((p) => <DescansoMini key={p.perfilId} sesion={p.datos.sesion} persona={enPareja ? p : null} />)}
          {activa ? (
            <button className="btn btn-primario btn-cab" onClick={() => (pendientes && hechas ? setHoja("terminar") : hechas ? terminar() : setHoja("terminar"))}>Terminar</button>
          ) : (
            <button className="btn btn-primario btn-cab" onClick={() => (pendientes || !hechas ? setHoja("terminar") : void cerrar())}>Listo</button>
          )}
        </div>
        <Totales personas={personas} />
      </header>

      <main className="entreno-cuerpo">
        {tarjetas.length === 0 && (
          <div className="vacio">
            <p>Añade el primer ejercicio para empezar.</p>
          </div>
        )}
        {tarjetas.map(([k, t], i) => {
          const comun = { activa, foco, setFoco, primero: i === 0, ultimo: i === tarjetas.length - 1,
            onRecord: (r: Record_) => { setRecord(r); if (ajustes.vibracion) vibrar([30, 60, 30]); },
            onAscenso: (d: DatosAscenso) => { setRecord(null); setAscensos((l) => [...l, d]); } };
          if (!enPareja) {
            const b = t.caras[0]!;
            const e = catalogo.porId.get(b.ejercicioId);
            if (!e) return null;
            return <BloqueEjercicio key={k} {...comun} bloque={b} ejercicio={e} persona={personas[0]!} onSustituir={() => setSustituir(b)} />;
          }
          return <TarjetaPareja key={k} {...comun} caras={t.caras} personas={personas} onSustituir={setSustituir} />;
        })}
        <div className="acciones-entreno">
          <button className="btn btn-sec btn-ancho" onClick={() => setHoja("anadir")}><Icono n="mas" />Añadir ejercicio</button>
          <button className="btn-texto" onClick={() => setHoja("nota")}><Icono n="nota" tam={18} />{sesion.nota ? "Ver nota" : "Nota de sesión"}</button>
        </div>
      </main>

      <div className="abajo">
        <AnimatePresence>
          {record && (
            <motion.div key="record" className="sello" role="status" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }} transition={{ ...transicion.rapida, duration: 0.22 }}>
              {record.liga ? (
                <span className="sello-casco">
                  {record.liga.de !== null && <Casco rango={record.liga.de} tam={64} />}
                  <Casco rango={record.liga.a} tam={64} />
                </span>
              ) : <Icono n="medalla" className="sello-icono" />}
              <div>
                <b>{record.liga ? nombreRango(record.liga.a) : MENSAJE_RECORD[record.tipos[0]!]}{record.persona ? ` de ${record.persona}` : ""}</b>
                <span>{record.nombre}: {record.marca}.{record.liga
                  ? record.tipos.length > 0 && ` ${MENSAJE_RECORD[record.tipos[0]!]}`
                  : record.e1rm !== null && ` 1RM estimado ${numero(record.e1rm, 1)} kg`}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {activa && !foco && (enPareja
          ? <BarraDescansosPareja titulares={[titular(personas[0]!), titular(personas[1]!)]} />
          : <DescansoBarra sesion={sesion} />)}
      </div>

      <AnimatePresence mode="wait">
        {ascenso && <Ascenso key={ascenso.marca} {...ascenso} vibracion={ajustes.vibracion} onCerrar={() => setAscensos((l) => l.filter((x) => x !== ascenso))} />}
      </AnimatePresence>

      <AnimatePresence>
        {foco && <TecladoConectado key="teclado" foco={foco} setFoco={setFoco} personas={personas} />}
      </AnimatePresence>

      <Hoja abierta={hoja === "anadir"} onCerrar={() => setHoja(null)} titulo="Añadir ejercicios" alta className="hoja-lista">
        <ListaEjercicios onElegir={async (ids) => { setHoja(null); await anadirEjercicios(sesion.id, ids); }} />
      </Hoja>
      <Hoja abierta={!!sustituir} onCerrar={() => setSustituir(null)} titulo="Sustituir ejercicio" alta className="hoja-lista">
        {sustituir && (
          <>
            <p className="sec hoja-ayuda">Las series hechas se mantienen.</p>
            <ListaEjercicios multi={false} sugeridos={catalogo.variantes(catalogo.porId.get(sustituir.ejercicioId)!).map((v) => v.id)}
              onElegir={async ([nuevo]) => {
                const de = catalogo.porId.get(sustituir.ejercicioId), a = nuevo && catalogo.porId.get(nuevo);
                setSustituir(null);
                setFoco(null); // el teclado podía estar en un dato que el nuevo no tiene
                const deshacer = de && a && await sustituirEjercicio(sustituir.id, de, a);
                if (deshacer) avisar({ texto: "Ejercicio sustituido.", ms: 6000, accion: { etiqueta: "Deshacer", fn: async () => {
                  if (!(await deshacer())) avisar({ texto: "No se puede deshacer: ya has apuntado algo en el nuevo." });
                } } });
              }} />
          </>
        )}
      </Hoja>
      <Hoja abierta={hoja === "terminar"} onCerrar={() => setHoja(null)} titulo={!hechas ? "No has marcado ninguna serie" : activa ? "¿Terminar el entreno?" : "¿Guardar los cambios?"}>
        {hechas ? (
          <>
            <p>{pendientes === 1 ? "Hay 1 serie sin marcar. Se descartará." : `Hay ${pendientes} series sin marcar. Se descartarán.`}</p>
            <button className="btn btn-primario btn-ancho" onClick={() => { setHoja(null); void (activa ? terminar() : cerrar()); }}>{activa ? "Terminar y descartarlas" : "Guardar"}</button>
            <button className="btn btn-sec btn-ancho" onClick={() => setHoja(null)}>{activa ? "Seguir entrenando" : "Seguir editando"}</button>
          </>
        ) : (
          <>
            <p>{activa ? "Si terminas ahora, el entreno no se guardará." : "Sin ninguna serie hecha, no queda nada que guardar."}</p>
            <button className="btn btn-sec btn-ancho" onClick={() => setHoja(null)}>{activa ? "Seguir entrenando" : "Seguir editando"}</button>
            <button className="btn btn-peligro btn-ancho" onClick={eliminar}>{activa ? "Descartar entreno" : "Eliminar entreno"}</button>
          </>
        )}
      </Hoja>
      <HojaSesion abierta={hoja === "sesion" || hoja === "renombrar"} renombrar={hoja === "renombrar"} onCerrar={() => setHoja(null)}
        onRenombrar={() => setHoja("renombrar")} datos={datos} pareja={pareja?.nombre ?? null}
        onPareja={() => setHoja("pareja")}
        onQuitarPareja={async () => { setHoja(null); await quitarPareja(sesion.id); avisar({ texto: `${pareja?.nombre ?? "La pareja"} ya no está en este entreno.` }); }}
        onDescartar={eliminar} />
      <HojaNota abierta={hoja === "nota"} onCerrar={() => setHoja(null)} titulo="Nota de la sesión" valor={sesion.nota ?? ""}
        onGuardar={(nota) => editarSesion(sesion.id, { nota })} />
      <HojaPersonas abierta={hoja === "pareja"} onCerrar={() => setHoja(null)} titulo="Entrenar con…" conDirectorio boton="Añadir" excluir={[sesion.perfilId]}
        onElegir={async (pid) => {
          const r = await anadirPareja(sesion.id, pid);
          if (r === "ocupada") { avisar({ texto: "Esa persona tiene otro entreno en curso en este móvil." }); return; }
          setHoja(null);
        }} />
    </div>
  );
}

// ------------------------------------------------------------------------------ piezas con reloj (se repintan solas)

function Cronometro({ desde }: { desde: number }) {
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tiempo num" aria-label={`Tiempo de entreno ${duracion((ahora - desde) / 1000)}`}>{duracion((ahora - desde) / 1000)}</span>;
}

function DescansoBarra({ sesion }: { sesion: SesionCargada["sesion"] }) {
  const restante = useRestante(sesion);
  useAvisoFin(sesion, restante);
  return <AnimatePresence>{restante !== null && <BarraDescanso key="d" sesion={sesion} restante={restante} />}</AnimatePresence>;
}

function DescansoMini({ sesion, persona }: { sesion: SesionCargada["sesion"]; persona: Persona | null }) {
  const restante = useRestante(sesion);
  useAvisoFin(sesion, restante, { nombre: persona?.nombre });
  if (restante === null) return null;
  return (
    <span className="descanso-mini num" aria-label={`Descanso${persona ? ` de ${persona.nombre}` : ""}: ${duracion(Math.max(0, restante))}`}>
      {persona ? <span className={`inicial persona-${persona.n}`} aria-hidden="true">{inicial(persona.nombre)}</span> : <Icono n="temporizador" tam={20} />}
      {duracion(Math.max(0, restante))}
    </span>
  );
}

const titular = (p: Persona) => ({ sesion: p.datos.sesion, nombre: p.nombre, n: p.n });
const inicial = (n: string) => n.slice(0, 1).toLocaleUpperCase("es") || "?";

function Totales({ personas }: { personas: Persona[] }) {
  const { catalogo } = useEstado();
  const conPeso = useConPeso();
  const ts = useMemo(() => personas.map(({ perfilId, datos, ajustes: a }) => {
    const ajustes = conPeso(perfilId, a);
    return totales(datos.bloques.flatMap((b) => {
      const e = catalogo.porId.get(b.ejercicioId);
      return e ? [{ ejercicio: e, series: datos.porBloque.get(b.id) ?? [] }] : [];
    }), { pesoCorporal: ajustes.pesoCorporal, pctPesoCorporal: ajustes.pctPesoCorporal });
  }), [personas, catalogo, conPeso]);
  if (personas.length > 1) {
    return (
      <div className="totales" aria-label="Totales de la sesión">
        {personas.map((p, i) => (
          <div key={p.perfilId} className="crece">
            <b className="num">{numero(ts[i]!.volumen, 0)} kg</b>
            <span className="recorte"><span className={`punto-persona persona-${p.n}`} aria-hidden="true" />{p.nombre} · {ts[i]!.series === 1 ? "1 serie" : `${numero(ts[i]!.series)} series`}</span>
          </div>
        ))}
      </div>
    );
  }
  const t = ts[0]!;
  const musculos = Object.entries(t.musculos).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([m]) => catalogo.taxonomia.musculos[m]?.nombre.split(" (")[0]?.toLowerCase()).join(", ");
  return (
    <div className="totales" aria-label="Totales de la sesión">
      <div><b className="num">{numero(t.volumen, 0)} kg</b><span>Volumen</span></div>
      <div><b className="num">{t.series}</b><span>Series</span></div>
      <div className="crece"><b className="musculos-txt">{musculos ? musculos[0]!.toUpperCase() + musculos.slice(1) : "–"}</b><span>Músculos</span></div>
    </div>
  );
}

// ------------------------------------------------------------------------------ bloque de ejercicio

interface ComunTarjeta {
  activa: boolean; foco: Foco | null; setFoco: (f: Foco | null) => void; primero: boolean; ultimo: boolean; onRecord: (r: Record_) => void; onAscenso: (d: DatosAscenso) => void;
}

/**
 * Modo Pareja: una tarjeta por ejercicio con una cara por participante. Se gira tocando el nombre del otro o
 * deslizando la cabecera; con movimiento reducido el contenido cambia sin giro.
 */
function TarjetaPareja({ caras, personas, onSustituir, ...comun }: ComunTarjeta & {
  caras: (Bloque | null)[]; personas: Persona[];
  onSustituir: (b: Bloque) => void;
}) {
  const { catalogo } = useEstado();
  const reducir = useReducedMotion();
  const [cara, setCara] = useState(() => (caras[0] ? 0 : 1));
  const sentido = useRef<1 | -1>(1);
  // Si el teclado apunta a una serie de la otra cara, se gira para que se vea lo que se escribe.
  const focoEn = comun.foco ? personas.findIndex((p) => p === personaDeSerie(personas, comun.foco!.serieId)) : -1;
  const focoAqui = focoEn >= 0 && caras[focoEn] && (personas[focoEn]!.datos.porBloque.get(caras[focoEn]!.id) ?? []).some((s) => s.id === comun.foco!.serieId);
  useEffect(() => { if (focoAqui && focoEn !== cara) setCara(focoEn); }, [focoAqui, focoEn, cara]);

  const girar = (i: number, dir: 1 | -1 = i > cara ? 1 : -1) => {
    if (i === cara) return;
    if (focoAqui) comun.setFoco(null);
    sentido.current = dir;
    setCara(i);
  };
  const persona = personas[cara]!;
  const bloque = caras[cara];
  const molde = caras.find((b): b is Bloque => !!b)!;
  const e = catalogo.porId.get(molde.ejercicioId);
  if (!e) return null;
  const selector = (
    <div className="personas" role="radiogroup" aria-label="Anotando para">
      {personas.map((p, i) => (
        <button key={p.perfilId} role="radio" aria-checked={i === cara} className={`persona-${p.n}`} onClick={() => girar(i)}>
          <span className="inicial" aria-hidden="true">{inicial(p.nombre)}</span><span className="recorte">{p.nombre}</span>
        </button>
      ))}
    </div>
  );
  const onGirar = (dir: 1 | -1) => girar(1 - cara, dir);
  const variantes = reducir
    ? { entra: { opacity: 1 }, sale: { opacity: 1 }, antes: { opacity: 1 } }
    : { antes: (d: number) => ({ rotateY: d * 90, opacity: 0.4 }), entra: { rotateY: 0, opacity: 1 }, sale: (d: number) => ({ rotateY: d * -90, opacity: 0.4 }) };
  return (
    <div className="tarjeta-pareja">
      <AnimatePresence mode="wait" initial={false} custom={sentido.current}>
        <motion.div key={cara} custom={sentido.current} variants={variantes} initial="antes" animate="entra" exit="sale"
          transition={{ duration: reducir ? 0 : 0.14, ease: curva.salida }}>
          {bloque ? (
            <BloqueEjercicio {...comun} bloque={bloque} ejercicio={e} persona={persona} selector={selector} onGirar={onGirar}
              onSustituir={() => onSustituir(bloque)} />
          ) : (
            <section className={`ej persona-${persona.n}`} aria-label={`${e.nombre}, ${persona.nombre}`}>
              <CabeceraEjercicio e={e} id={`ej-${molde.id}-${persona.n}`} onGirar={onGirar} />
              {selector}
              <div className="cara-vacia">
                <p className="sec">{persona.nombre} no hace este ejercicio.</p>
                <button className="btn btn-sec" onClick={() => anadirCara(molde.id, persona.datos.sesion.id)}><Icono n="mas" tam={18} />Añadir a {persona.nombre}</button>
              </div>
            </section>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Cabecera del ejercicio. En Modo Pareja, deslizarla en horizontal gira la tarjeta. */
function CabeceraEjercicio({ e, id, onGirar, menu }: { e: Ejercicio; id: string; onGirar?: (dir: 1 | -1) => void; menu?: ReactNode }) {
  // Un deslizamiento que acaba sobre el nombre no debe abrir la ficha.
  const deslizando = useRef(false);
  return (
    <motion.div className={`ej-cab ${onGirar ? "girable" : ""}`}
      onPanStart={onGirar ? () => { deslizando.current = true; } : undefined}
      onPanEnd={onGirar ? (_, info) => {
        setTimeout(() => { deslizando.current = false; }, 0);
        if (Math.abs(info.offset.x) > 48 && Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.5) onGirar(info.offset.x < 0 ? 1 : -1);
      } : undefined}
      onClickCapture={(ev) => { if (deslizando.current) { ev.preventDefault(); ev.stopPropagation(); deslizando.current = false; } }}>
      <Link to={`/ejercicios/${e.id}`} className="ej-mini" tabIndex={-1} aria-hidden="true" draggable={false}><Miniatura e={e} tam={44} /></Link>
      <h2 className="crece ej-nombre" id={id}><Link to={`/ejercicios/${e.id}`} draggable={false}>{e.nombre}</Link></h2>
      {menu}
    </motion.div>
  );
}

function BloqueEjercicio({ bloque, ejercicio: e, persona, selector, onGirar, activa, foco, setFoco, primero, ultimo, onSustituir, onRecord, onAscenso }: ComunTarjeta & {
  bloque: Bloque; ejercicio: Ejercicio; persona: Persona; selector?: ReactNode; onGirar?: (dir: 1 | -1) => void;
  onSustituir: () => void;
}) {
  const { ajustes: dispositivo, catalogo: { ligas } } = useEstado();
  const reducir = useReducedMotion();
  const { perfilId, ajustes } = persona;
  const sesion = persona.datos.sesion;
  const inicio = sesion.inicio;
  const series = persona.datos.porBloque.get(bloque.id) ?? [];
  const enPareja = !!selector;
  const avisar = useAvisos();
  const [menu, setMenu] = useState<null | "menu" | "nota" | "descanso" | "liga">(null);
  const cerrarMenu = useCallback(() => setMenu(null), []);
  const conCrono = e.registro === "tiempo" && bloque.medida !== "respiraciones" && activa;
  const [tipoDe, setTipoDe] = useState<Serie | null>(null);
  const anteriores = useLiveQuery(() => seriesAnteriores(perfilId, e.id, inicio), [perfilId, e.id, inicio]) ?? [];
  const historial = useLiveQuery(() => historialCompleto(perfilId, e.id, inicio), [perfilId, e.id, inicio]);
  const pref = useLiveQuery(() => prefDe(perfilId, e.id), [perfilId, e.id]);
  const campos = camposDe(e, bloque);
  const conPeso = e.registro === "peso_reps" || e.registro === "lastre";

  const fantasmas = useMemo(() => series.map((_, i) => fantasmaDe(series, i, anteriores, bloque.objetivo)), [series, anteriores, bloque.objetivo]);
  const previos = useMemo(() => series.map((_, i) => anteriorDe(series, i, anteriores)), [series, anteriores]);

  // La serie que toca y, si está a un paso del récord, lo que hace falta para batirlo.
  const iPaso = series.findIndex((x) => x.hecha !== 1 && x.tipo !== "calentamiento");
  const meta = useMemo(() => {
    if (!historial?.length || iPaso < 0) return null;
    const x = series[iPaso]!, g = fantasmas[iPaso];
    return metaRecord([...historial.flatMap((h) => h.series), ...series.filter((y) => y.hecha === 1)],
      { kg: x.kg ?? g?.kg ?? null, reps: x.reps ?? g?.reps ?? null, segundos: x.segundos ?? g?.segundos ?? null }, previos[iPaso] ?? null, e.registro);
  }, [historial, iPaso, series, fantasmas, previos, e.registro]);

  // Liga: la de ahora, contando lo que ya se ha hecho hoy.
  const quien = usePersonaLiga(persona);
  const medida = ligas?.ejercicios[e.id];
  /** Lo de hoy en este ejercicio, también si está dos veces en el entreno. */
  const deHoy = useMemo(() => persona.datos.bloques.filter((b) => b.ejercicioId === e.id).flatMap((b) => persona.datos.porBloque.get(b.id) ?? []), [persona.datos, e.id]);
  const liga = useMemo(() => (ligas && quien && historial ? estadoLiga(medida, ligas.anclas, quien, [...historial, { fecha: inicio, series: deHoy }], inicio, e.material) : null),
    [ligas, quien, historial, medida, deHoy, inicio, e.material]);
  const subida = (s: Serie) => (activa && ligas && quien && historial
    ? ascensoLiga(medida, ligas.anclas, quien, historial, deHoy.filter((x) => x.id !== s.id), s, inicio) : null);
  // Si la serie que toca va a cambiar de liga, los dos cascos se preparan antes para que la forja empiece al marcarla.
  const enCurso = persona.datos.bloques.find((b) => (persona.datos.porBloque.get(b.id) ?? []).some((x) => x.hecha !== 1))?.id === bloque.id;
  const toca = enCurso && !reducir ? series[iPaso] : undefined, sugerida = fantasmas[iPaso];
  const prevista = toca && subida({ ...toca, hecha: 1, kg: toca.kg ?? sugerida?.kg ?? null, reps: toca.reps ?? sugerida?.reps ?? null, segundos: toca.segundos ?? sugerida?.segundos ?? null });
  const [deCasco, aCasco] = prevista?.completo ? [prevista.de, prevista.a] : [null, null];
  useEffect(() => {
    if (deCasco === null || aCasco === null) return;
    const t = setTimeout(() => { void casco(deCasco); void casco(aCasco); }, 500);
    return () => clearTimeout(t);
  }, [deCasco, aCasco]);

  /** Con la serie ya guardada (o lo que le falta), enseña lo que toca: el campo vacío o el récord. */
  const alMarcar = (r: Awaited<ReturnType<typeof marcarSerie>>, serieId: string) => {
    if (!r) return;
    if ("falta" in r) { vibrar(40); setFoco({ serieId, campo: r.falta, nuevo: true }); return; }
    const s = r.serie;
    if (dispositivo.vibracion) vibrar(10);
    const marca = textoSerie(s, e.registro, " kg"), quienEs = enPareja ? persona.nombre : undefined;
    // Sin historial de ese ejercicio no se anuncian récords: todo lo sería (también lo de la pareja si su cuenta no lo comparte).
    let tipos: TipoRecord[] = [];
    if (conPeso && historial?.length) {
      const previos = calcularRecords(historial.map((h) => h.series));
      for (const otra of series) if (otra.hecha === 1 && otra.orden < s.orden) acumular(previos, otra);
      tipos = recordsDeSerie(s, previos);
    }
    const sube = subida(s), clave = `${sesion.id}:${e.id}:${sube?.a}`, nueva = sube && !celebrados.has(clave) ? sube : null;
    if (nueva) celebrados.add(clave);
    if (nueva?.completo && nueva.de !== null) {
      const falta = estadoLiga(medida, ligas!.anclas, quien!, [{ fecha: inicio, series: [s] }], inicio, e.material)?.falta;
      onAscenso({ de: nueva.de, a: nueva.a, marca: `${quienEs ? `${quienEs}: ` : ""}${e.nombre}, ${marca}${tipos.length ? `. ${MENSAJE_RECORD[tipos[0]!]}` : ""}`, falta: falta ? faltaLarga(falta) : null });
    } else if (nueva || tipos.length) {
      onRecord({ nombre: e.nombre, tipos, marca, e1rm: tipos.length ? e1rm(s.kg ?? 0, s.reps ?? 0) : null, persona: quienEs, liga: nueva ?? undefined });
    }
  };
  const marcar = async (s: Serie, i: number) =>
    s.hecha === 1 ? desmarcarSerie(s.id) : alMarcar(await marcarSerie(s.id, e.registro, fantasmas[i] ?? null), s.id);

  const borrar = async (s: Serie) => {
    const deshacer = await quitarSerie(s.id);
    avisar({ texto: "Serie eliminada.", accion: { etiqueta: "Deshacer", fn: deshacer }, ms: 5000 });
  };

  /** Cronómetro o cuenta atrás terminado: se apunta el tiempo y se marca la serie. */
  const finCrono = async (s: Serie, i: number, segundos: number) =>
    alMarcar(await terminarCrono(s.id, segundos, e.registro, fantasmas[i] ?? null), s.id);

  // Con liga, los tres puntos van en su fila para dejar todo el ancho al nombre; sin ella, junto al nombre.
  const opciones = <button className="icono-btn" onClick={() => setMenu("menu")} aria-label={`Opciones de ${e.nombre}`}><Icono n="puntos" /></button>;

  let numeroEfectiva = 0;
  return (
    <section className={`ej ${enPareja ? `persona-${persona.n}` : ""}`} aria-labelledby={`ej-${bloque.id}`}>
      <CabeceraEjercicio e={e} id={`ej-${bloque.id}`} onGirar={onGirar} menu={liga?.actual ? undefined : opciones} />
      {selector}
      {liga?.actual && (
        <div className="liga-ej">
          <button className="chip-liga" onClick={() => setMenu("liga")} aria-haspopup="dialog">
            <Casco rango={liga.actual.rango} tam={28} />{nombreRango(liga.actual.rango)}{liga.falta && ` · ${faltaCorta(liga.falta)}`}
          </button>
          {opciones}
        </div>
      )}
      {(bloque.nota || pref?.nota) && (
        <p className="nota-linea"><Icono n="nota" tam={16} />{bloque.nota || pref?.nota}</p>
      )}

      <div className="tabla" role="table" aria-label={`Series de ${e.nombre}`}>
        <div className={`fila-serie cab cols-${campos.length}${conCrono ? "c" : ""}`} role="row">
          <span role="columnheader">Serie</span><span role="columnheader">Anterior</span>
          {campos.map((c) => <span key={c.campo} role="columnheader">{c.titulo}</span>)}
          {conCrono && <span role="columnheader"><span className="solo-lector">Cronómetro</span><Icono n="temporizador" tam={16} /></span>}
          <span role="columnheader"><span className="solo-lector">Hecha</span><Icono n="check" tam={16} /></span>
        </div>
        <AnimatePresence initial={false}>
          {series.map((s, i) => {
            const g = fantasmas[i];
            if (s.tipo !== "calentamiento" && s.lado !== "der") numeroEfectiva++;
            return (
              <FilaSerie key={s.id} serie={s} registro={e.registro} campos={campos} numero={numeroEfectiva} fantasma={g ?? null} anterior={previos[i] ?? null}
                crono={conCrono ? { sesion, objetivo: g?.segundos ?? null, onFin: (seg) => finCrono(s, i, seg) } : null}
                foco={foco?.serieId === s.id ? foco.campo : null}
                meta={i === iPaso ? meta : null}
                onCampo={(campo) => setFoco({ serieId: s.id, campo, nuevo: true })}
                onTipo={() => setTipoDe(s)} onMarcar={() => marcar(s, i)} onBorrar={() => borrar(s)} />
            );
          })}
        </AnimatePresence>
      </div>
      <button className="anadir" onClick={() => anadirSerie(bloque.id)}><Icono n="mas" tam={20} />{bloque.porLados ? "Añadir serie (izquierda y derecha)" : "Añadir serie"}</button>

      {liga && medida && quien && <HojaLiga abierta={menu === "liga"} onCerrar={cerrarMenu} e={e} medida={medida} persona={quien} estado={liga} />}
      <Hoja abierta={menu === "menu"} onCerrar={() => setMenu(null)} titulo={e.nombre}>
        <ul className="menu">
          <li><button onClick={() => setMenu("nota")}><Icono n="nota" />Nota del ejercicio</button></li>
          <li><button onClick={() => setMenu("descanso")}><Icono n="temporizador" />Descanso: {duracion(bloque.descanso ?? pref?.descanso ?? ajustes.descanso)}</button></li>
          <li><button onClick={() => { setMenu(null); onSustituir(); }}><Icono n="cambiar" />Sustituir por otro ejercicio</button></li>
          {(e.unilateral || bloque.porLados) && <li><button onClick={() => { setMenu(null); void cambiarPorLados(bloque.id, !bloque.porLados); }}>
            <Icono n="copiar" />{bloque.porLados ? "Registrar sin separar lados" : "Registrar izquierda y derecha"}</button></li>}
          {!primero && <li><button onClick={() => { setMenu(null); void moverEjercicio(bloque.id, -1); }}><Icono n="arriba" />Mover arriba</button></li>}
          {!ultimo && <li><button onClick={() => { setMenu(null); void moverEjercicio(bloque.id, 1); }}><Icono n="abajo" />Mover abajo</button></li>}
          <li><button className="peligro" onClick={async () => {
            setMenu(null);
            const deshacer = await quitarEjercicio(bloque.id);
            avisar({ texto: "Ejercicio quitado.", accion: { etiqueta: "Deshacer", fn: deshacer }, ms: 6000 });
          }}><Icono n="papelera" />Quitar ejercicio</button></li>
        </ul>
      </Hoja>
      <HojaNota abierta={menu === "nota"} onCerrar={() => setMenu(null)} titulo="Nota del ejercicio"
        ayuda="Se guarda para las próximas veces que hagas este ejercicio." valor={bloque.nota || pref?.nota || ""}
        onGuardar={(nota) => apuntarNotaEjercicio(bloque.id, nota)} />
      <Hoja abierta={menu === "descanso"} onCerrar={() => setMenu(null)} titulo="Descanso de este ejercicio">
        <p className="sec hoja-ayuda">Se usará también las próximas veces.</p>
        <div className="opciones-rejilla">
          {[0, 30, 45, 60, 90, 120, 150, 180, 240, 300].map((d) => (
            <button key={d} className="chip" aria-pressed={(bloque.descanso ?? pref?.descanso ?? ajustes.descanso) === d}
              onClick={async () => { await fijarDescanso(bloque.id, d); setMenu(null); }}>
              {d === 0 ? "Sin descanso" : duracion(d)}
            </button>
          ))}
        </div>
      </Hoja>
      <Hoja abierta={!!tipoDe} onCerrar={() => setTipoDe(null)} titulo="Tipo de serie">
        <ul className="menu">
          {TIPOS.map((t) => (
            <li key={t.tipo}>
              <button className={tipoDe?.tipo === t.tipo ? "activa" : ""} onClick={async () => { if (tipoDe) await cambiarTipoSerie(tipoDe.id, t.tipo); setTipoDe(null); }}>
                <span className={`letra-tipo t-${t.tipo}`}>{t.letra || "1"}</span>
                <span className="menu-texto"><span>{t.nombre}</span><span className="sec">{t.ayuda}</span></span>
              </button>
            </li>
          ))}
          <li><button className="peligro" onClick={async () => { const s = tipoDe; setTipoDe(null); if (s) await borrar(s); }}><Icono n="papelera" />Eliminar serie</button></li>
        </ul>
      </Hoja>
    </section>
  );
}

// ------------------------------------------------------------------------------ fila de serie

interface CronoFila { sesion: Sesion; objetivo: number | null; onFin: (segundos: number) => void }

function FilaSerie({ serie: s, registro, campos, numero: n, fantasma, anterior, crono, foco, meta, onCampo, onTipo, onMarcar, onBorrar }: {
  serie: Serie; registro: Registro; campos: { campo: Campo; titulo: string }[]; numero: number; fantasma: ReturnType<typeof previoPara>;
  anterior: ReturnType<typeof previoPara>; crono: CronoFila | null; foco: Campo | null; meta: number | null;
  onCampo: (c: Campo) => void; onTipo: () => void; onMarcar: () => void; onBorrar: () => void;
}) {
  const reducir = useReducedMotion();
  const [arrastrando, setArrastrando] = useState(false);
  const hecha = s.hecha === 1;
  const cal = s.tipo === "calentamiento";
  const letra = LETRA[s.tipo] || String(n);
  const lado = s.lado === "izq" ? "Izq" : s.lado === "der" ? "Der" : null;
  const corriendo = crono?.sesion.crono?.serieId === s.id ? crono.sesion.crono : null;
  return (
    <motion.div className="fila-serie-envoltura" layout={!reducir} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2 }}>
      {arrastrando && <div className="fila-borrar" aria-hidden="true"><Icono n="papelera" />Eliminar</div>}
      <motion.div role="row" className={`fila-serie cols-${campos.length}${crono ? "c" : ""} ${hecha ? "hecha" : ""}`}
        drag="x" dragDirectionLock dragConstraints={{ left: -120, right: 0 }} dragElastic={{ left: 0.2, right: 0 }} dragSnapToOrigin
        onDragStart={() => setArrastrando(true)}
        onDragEnd={(_, info) => { if (info.offset.x < -90) onBorrar(); }}
        onDragTransitionEnd={() => setArrastrando(false)}>
        <span role="cell">
          <button className={`tipo t-${s.tipo} ${lado ? "con-lado" : ""}`} onClick={onTipo}
            aria-label={`Serie ${cal ? "de calentamiento" : n}${lado ? `, lado ${lado === "Izq" ? "izquierdo" : "derecho"}` : ""}, tipo ${TIPOS.find((t) => t.tipo === s.tipo)?.nombre}. Cambiar tipo`}>
            {lado === "Der" && !cal ? "" : letra}{lado && <small>{lado}</small>}
          </button>
        </span>
        <span role="cell" className="ant num">{!anterior ? "–" : meta !== null && !hecha ? <AnteriorConMeta texto={textoSerie(anterior, registro)} meta={meta} registro={registro} /> : textoSerie(anterior, registro)}</span>
        {campos.map(({ campo }) => {
          const v = valorCampo(s, campo);
          const fv = fantasma ? valorCampo(fantasma, campo) : null;
          return (
            <span role="cell" key={campo}>
              {corriendo && campo === "segundos" ? <CronoCifra crono={corriendo} /> :
              <button className={`celda num ${v == null ? "fantasma" : ""} ${foco === campo ? "activa" : ""}`} onClick={() => onCampo(campo)}
                aria-label={`${AJUSTES[campo].etiqueta}: ${v == null ? (fv == null ? "vacío" : `${mostrar(fv, campo)}, sugerido`) : mostrar(v, campo)}`}>
                {v != null ? mostrar(v, campo) : mostrar(fv, campo)}
              </button>}
            </span>
          );
        })}
        {crono && (
          <span role="cell">
            {!hecha && <BotonCrono serie={s} crono={crono} corriendo={corriendo} valor={s.segundos ?? crono.objetivo} />}
          </span>
        )}
        <span role="cell">
          <motion.button className={`disco ${hecha ? "lleno" : ""}`} onClick={onMarcar} aria-pressed={hecha}
            aria-label={hecha ? "Serie hecha. Tocar para desmarcar" : "Marcar serie como hecha"}
            animate={hecha && !reducir ? { scale: [0.9, 1] } : { scale: 1 }} transition={{ type: "spring", duration: 0.35, bounce: 0.25 }}>
            <Icono n="check" tam={22} />
          </motion.button>
        </span>
      </motion.div>
    </motion.div>
  );
}

// ------------------------------------------------------------------------------ teclado conectado a la serie con foco

function TecladoConectado({ foco, setFoco, personas }: { foco: Foco; setFoco: (f: Foco | null) => void; personas: Persona[] }) {
  const { catalogo } = useEstado();
  const persona = personaDeSerie(personas, foco.serieId) ?? personas[0]!;
  const { perfilId } = persona;
  const { bloques, porBloque, sesion } = persona.datos;
  const buffer = useRef<string | null>(null);

  // localizar serie, bloque y ejercicio
  const bloque = bloques.find((b) => (porBloque.get(b.id) ?? []).some((s) => s.id === foco.serieId));
  const series = bloque ? porBloque.get(bloque.id) ?? [] : [];
  const idx = series.findIndex((s) => s.id === foco.serieId);
  const s = series[idx];
  const e = bloque ? catalogo.porId.get(bloque.ejercicioId) : undefined;
  const anteriores = useLiveQuery(() => (bloque ? seriesAnteriores(perfilId, bloque.ejercicioId, sesion.inicio) : Promise.resolve([])),
    [perfilId, bloque?.ejercicioId, sesion.inicio]) ?? [];

  useEffect(() => { buffer.current = null; }, [foco.serieId, foco.campo]);

  // La fila activa siempre queda por encima del teclado.
  useEffect(() => {
    const t = setTimeout(() => {
      const el = document.querySelector(".celda.activa");
      const tec = document.querySelector<HTMLElement>(".teclado");
      if (!el || !tec) return;
      // Con su altura y no con su posición: al abrirse, el teclado aún está subiendo.
      const r = el.getBoundingClientRect(), tope = window.innerHeight - tec.offsetHeight - 16;
      if (r.bottom > tope) window.scrollBy({ top: r.bottom - tope, behavior: "smooth" });
      else if (r.top < 140) window.scrollBy({ top: r.top - 160, behavior: "smooth" });
    }, 60);
    return () => clearTimeout(t);
  }, [foco.serieId, foco.campo]);

  const cerrar = useCallback(() => setFoco(null), [setFoco]);
  if (!bloque || !s || !e) return null;

  const fantasma = fantasmaDe(series, idx, anteriores, bloque.objetivo);
  const anterior = anteriorDe(series, idx, anteriores);
  const campos = camposDe(e, bloque).map((c) => c.campo);
  const actual = valorCampo(s, foco.campo);
  const base = actual ?? (fantasma ? valorCampo(fantasma, foco.campo) : null);

  const guardar = (n: number | null) => {
    const v = n == null ? null : Math.max(0, foco.campo === "metros" ? Math.round(n * 1000) : n);
    void escribirSerie(s.id, { [foco.campo]: v });
  };
  const tecla = (t: string) => {
    let b = buffer.current ?? (foco.nuevo ? "" : actual == null ? "" : String(actual).replace(".", ","));
    if (t === "borrar") b = b.slice(0, -1);
    else if (t === ",") { if (!b.includes(",")) b = (b || "0") + ","; }
    else if (b.replace(",", "").length < 6) b = b === "0" ? t : b + t;
    buffer.current = b;
    setFoco({ ...foco, nuevo: false });
    guardar(parsear(b));
  };
  const ajuste = (d: number) => {
    buffer.current = null;
    setFoco({ ...foco, nuevo: true });
    guardar(Math.round(((base ?? 0) + d) * 1000) / 1000);
  };
  const siguiente = () => {
    const i = campos.indexOf(foco.campo);
    if (i < campos.length - 1) return setFoco({ serieId: s.id, campo: campos[i + 1]!, nuevo: true });
    const prox = series[idx + 1];
    if (prox) return setFoco({ serieId: prox.id, campo: campos[0]!, nuevo: true });
    cerrar();
  };
  const i = campos.indexOf(foco.campo);
  const etiquetaSig = i < campos.length - 1 ? `Siguiente: ${AJUSTES[campos[i + 1]!].etiqueta}` : series[idx + 1] ? "Siguiente serie" : "Hecho";
  const numSerie = s.tipo === "calentamiento" ? "calentamiento" : String(series.slice(0, idx + 1).filter((x) => x.tipo !== "calentamiento").length);

  return (
    <Teclado titulo={`${personas.length > 1 ? `${persona.nombre}, serie` : "Serie"} ${numSerie}: ${AJUSTES[foco.campo].etiqueta}`} anterior={anterior ? textoSerie(anterior, e.registro) : null}
      campo={foco.campo} pista={campos.includes("kg") ? catalogo.ligas?.pesos[catalogo.ligas.ejercicios[e.id]?.peso ?? ""] : undefined} siguiente={etiquetaSig} onTecla={tecla} onAjuste={ajuste} onSiguiente={siguiente} onCerrar={cerrar} />
  );
}

// ------------------------------------------------------------------------------ hojas auxiliares

function HojaNota({ abierta, onCerrar, titulo, valor, onGuardar, ayuda }: {
  abierta: boolean; onCerrar: () => void; titulo: string; valor: string; onGuardar: (v: string) => unknown; ayuda?: string;
}) {
  const [txt, setTxt] = useState(valor);
  useEffect(() => { if (abierta) setTxt(valor); }, [abierta, valor]);
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={titulo}>
      {ayuda && <p className="sec hoja-ayuda">{ayuda}</p>}
      <label className="solo-lector" htmlFor="nota-txt">{titulo}</label>
      <textarea id="nota-txt" name="nota" autoComplete="off" className="area" rows={4} value={txt} onChange={(ev) => setTxt(ev.target.value)} />
      <button className="btn btn-primario btn-ancho" onClick={async () => { await onGuardar(txt.trim()); onCerrar(); }}>Guardar nota</button>
    </Hoja>
  );
}

function HojaSesion({ abierta, renombrar, onCerrar, onRenombrar, onDescartar, datos, pareja, onPareja, onQuitarPareja }: {
  abierta: boolean; renombrar: boolean; onCerrar: () => void; onRenombrar: () => void; onDescartar: () => void; datos: SesionCargada;
  pareja: string | null; onPareja: () => void; onQuitarPareja: () => void;
}) {
  const [nombre, setNombre] = useState(datos.sesion.nombre);
  const [confirmar, setConfirmar] = useState<false | "descartar" | "pareja">(false);
  useEffect(() => { if (abierta) { setNombre(datos.sesion.nombre); setConfirmar(false); } }, [abierta, datos.sesion.nombre]);
  const activa = datos.sesion.estado === "activa";
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo={renombrar ? "Nombre del entreno" : "Entreno"}>
      {renombrar ? (
        <form onSubmit={async (ev) => { ev.preventDefault(); await editarSesion(datos.sesion.id, { nombre: nombre.trim() || datos.sesion.nombre }); onCerrar(); }}>
          <label className="solo-lector" htmlFor="nombre-ses">Nombre</label>
          <input id="nombre-ses" name="nombre-entreno" autoComplete="off" className="entrada" value={nombre} onChange={(ev) => setNombre(ev.target.value)} enterKeyHint="done" />
          <button className="btn btn-primario btn-ancho" type="submit">Guardar nombre</button>
        </form>
      ) : confirmar === "pareja" ? (
        <>
          <p>Se borrará lo apuntado para {pareja}.</p>
          <button className="btn btn-peligro btn-ancho" onClick={onQuitarPareja}>Quitar a {pareja}</button>
          <button className="btn btn-sec btn-ancho" onClick={() => setConfirmar(false)}>Cancelar</button>
        </>
      ) : confirmar ? (
        <>
          <p>{activa ? "Se borrará todo lo apuntado en este entreno." : "Se borrará este entreno del historial."}</p>
          <button className="btn btn-peligro btn-ancho" onClick={onDescartar}>{activa ? "Descartar entreno" : "Eliminar entreno"}</button>
          <button className="btn btn-sec btn-ancho" onClick={() => setConfirmar(false)}>Cancelar</button>
        </>
      ) : (
        <ul className="menu">
          <li><button onClick={onRenombrar}><Icono n="editar" />Cambiar nombre</button></li>
          {activa && (pareja
            ? <li><button onClick={() => setConfirmar("pareja")}><Icono n="usuario" />Quitar a {pareja}</button></li>
            : <li><button onClick={onPareja}><Icono n="usuario" />Añadir pareja</button></li>)}
          <li><button className="peligro" onClick={() => setConfirmar("descartar")}><Icono n="papelera" />{activa ? "Descartar entreno" : "Eliminar entreno"}</button></li>
        </ul>
      )}
    </Hoja>
  );
}

// ------------------------------------------------------------------------------ cronómetro y cuenta atrás de una serie

/** Con objetivo, cuenta atrás y marca la serie al llegar a cero. Sin objetivo, cronómetro hasta que lo pares. */
function BotonCrono({ serie, crono, corriendo, valor }: { serie: Serie; crono: CronoFila; corriendo: Sesion["crono"]; valor: number | null }) {
  const { ajustes } = useEstado();
  const fin = useRef(false);
  const [, tic] = useState(0);
  useEffect(() => {
    if (!corriendo) return;
    fin.current = false;
    const t = setInterval(() => tic((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [corriendo]);
  const transcurrido = corriendo ? Math.floor((Date.now() - corriendo.inicio) / 1000) : 0;
  useEffect(() => {
    if (!corriendo?.objetivo || fin.current || transcurrido < corriendo.objetivo) return;
    fin.current = true;
    if (ajustes.sonido) sonarFinDescanso();
    if (ajustes.vibracion) vibrar([200, 100, 200]);
    crono.onFin(corriendo.objetivo);
  });
  if (corriendo) {
    return (
      <button className="crono-btn activo" onClick={() => { fin.current = true; crono.onFin(Math.max(1, transcurrido)); }}
        aria-label={corriendo.objetivo ? "Parar la cuenta atrás y apuntar el tiempo hecho" : "Parar el cronómetro y apuntar el tiempo"}>
        <Icono n="parar" tam={20} relleno />
      </button>
    );
  }
  return (
    <button className="crono-btn" aria-label={valor ? `Empezar cuenta atrás de ${duracion(valor)}` : "Empezar cronómetro"}
      onClick={() => { if (ajustes.sonido) sonarAviso(); void empezarCrono(serie.id, valor || null); }}>
      <Icono n="play" tam={20} relleno />
    </button>
  );
}

function CronoCifra({ crono }: { crono: NonNullable<Sesion["crono"]> }) {
  const [, tic] = useState(0);
  useEffect(() => { const t = setInterval(() => tic((n) => n + 1), 250); return () => clearInterval(t); }, []);
  const seg = Math.floor((Date.now() - crono.inicio) / 1000);
  const mostrarSeg = crono.objetivo ? Math.max(0, crono.objetivo - seg) : seg;
  return <span className="celda crono-cifra num" role="timer" aria-live="off">{duracion(mostrarSeg)}</span>;
}
