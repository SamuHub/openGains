import type { Rutina } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import { rutaGym } from "./Gym";
import { sesionActiva } from "../db/acciones";
import { crearSesionPasada, elegirPareja, empezarEntreno, parejaElegida } from "../db/empezar";
import { HojaPersonas } from "../ui/Personas";
import { historial } from "../db/consultas";
import { HojaPasado } from "./Gym";
import { rutinasDe } from "../db/rutinas";
import type { Catalogo } from "./catalogo/catalogo";
import { useEstado } from "../estado";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { AnimatePresence, motion } from "motion/react";
import { transicion } from "../ui/movimiento";

export function useEmpezarRutina() {
  const { perfilId } = useEstado();
  const nav = useNavigate();
  const avisar = useAvisos();
  return async (r: Rutina) => {
    const activa = await sesionActiva(perfilId);
    if (activa) { avisar({ texto: "Ya tienes un entreno en curso.", accion: { etiqueta: "Volver a él", fn: () => nav(`/entreno/${activa.id}`) } }); return; }
    nav(`/entreno/${await empezarEntreno(perfilId, { rutina: r })}`);
  };
}

export function Entrenar() {
  const { perfilId, catalogo, ajustes } = useEstado();
  const nav = useNavigate();
  const volver = useVolver("/gym");
  const avisar = useAvisos();
  const empezar = useEmpezarRutina();
  const activa = useLiveQuery(() => sesionActiva(perfilId), [perfilId]);
  const datos = useLiveQuery(() => rutinasDe(perfilId), [perfilId]);
  const ultima = useLiveQuery(async () => (await historial(perfilId, catalogo, ajustes, 1))[0] ?? null, [perfilId, catalogo, ajustes]);
  const [pasado, setPasado] = useState(false);
  const [elegir, setElegir] = useState(false);
  const pareja = useLiveQuery(parejaElegida, []) ?? null;

  // Aquí solo se empieza; crear y editar rutinas es cosa de Gym › Rutinas.
  const tarjeta = (r: Rutina) => (
    <motion.li key={r.id} className="rutina" layout="position" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }} transition={transicion.rapida}>
      <div className="rutina-texto">
        <b>{r.nombre}</b>
        <span className="sec">{resumenRutina(r, catalogo)}</span>
      </div>
      <div className="rutina-acciones">
        <button className="btn btn-primario btn-peq" onClick={() => empezar(r)} disabled={!r.ejercicios.length}><Icono n="play" tam={18} relleno />Empezar</button>
      </div>
    </motion.li>
  );

  const sinCarpeta = datos?.rutinas.filter((r) => !r.carpetaId || !datos.carpetas.some((c) => c.id === r.carpetaId)) ?? [];

  return (
    <main className="pagina entrenar">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle">Entrenar</h1>
      {activa ? (
        <button className="tarjeta-activa" onClick={() => nav(`/entreno/${activa.id}`)}>
          <span className="sec">Entreno en curso</span><b>{activa.nombre}</b><span className="btn btn-primario">Volver al entreno</span>
        </button>
      ) : (
        <div className="empezar">
          {pareja && (
            <div className="con-pareja" role="status">
              <span className="inicial persona-2" aria-hidden="true">{pareja.nombre.slice(0, 1).toLocaleUpperCase("es")}</span>
              <b className="crece">Con {pareja.nombre}</b>
              <button className="btn-texto" onClick={() => elegirPareja(null)} aria-label={`Entrenar sin ${pareja.nombre}`}>Quitar</button>
            </div>
          )}
          <button className="btn btn-primario btn-grande" onClick={async () => nav(`/entreno/${await empezarEntreno(perfilId)}`)}>
            <Icono n="mas" />Empezar entreno vacío
          </button>
          {ultima && (
            <button className="btn btn-sec btn-grande" onClick={async () => nav(`/entreno/${await empezarEntreno(perfilId, { repetirDe: ultima.sesion.id })}`)}>
              <Icono n="repetir" /><span className="btn-dos-lineas"><span>Repetir el último</span><span className="sec">{ultima.sesion.nombre}</span></span>
            </button>
          )}
          <div className="botones-fila">
            {!pareja && <button className="btn-texto" onClick={() => setElegir(true)}><Icono n="usuario" tam={18} />Entrenar en pareja</button>}
            <button className="btn-texto" onClick={() => setPasado(true)}>Registrar un entreno pasado</button>
          </div>
        </div>
      )}

      <section>
        <div className="seccion-cab">
          <h2 className="h2">Tus rutinas</h2>
          <Link className="btn-texto" to={rutaGym("rutinas")}>Editar</Link>
        </div>
        {datos && !datos.rutinas.length && <p className="sec vacio-texto">Aún no tienes rutinas. <Link to={rutaGym("rutinas")}>Créalas en Gym › Rutinas</Link>.</p>}
        {datos?.carpetas.map((c) => {
          const rs = datos.rutinas.filter((r) => r.carpetaId === c.id);
          if (!rs.length) return null;
          return (
            <section key={c.id} className="carpeta">
              <div className="carpeta-cab"><h3><Icono n="carpeta" tam={18} />{c.nombre}</h3></div>
              <ul className="rutinas"><ListaRutinas>{rs.map((r) => tarjeta(r))}</ListaRutinas></ul>
            </section>
          );
        })}
        {sinCarpeta.length > 0 && (
          <section className="carpeta">
            {!!datos?.carpetas.length && <div className="carpeta-cab"><h3>Sin carpeta</h3></div>}
            <ul className="rutinas"><ListaRutinas>{sinCarpeta.map((r) => tarjeta(r))}</ListaRutinas></ul>
          </section>
        )}
      </section>

      <HojaPersonas abierta={elegir} onCerrar={() => setElegir(false)} titulo="Entrenar con…" conDirectorio boton="Elegir" excluir={[perfilId]}
        onElegir={async (pid) => {
          if (await sesionActiva(pid)) { avisar({ texto: "Esa persona tiene otro entreno en curso en este móvil." }); return; }
          await elegirPareja(pid);
          setElegir(false);
        }} />
      <HojaPasado abierta={pasado} onCerrar={() => setPasado(false)} onCrear={async (ini, min) => {
        setPasado(false);
        nav(`/entreno/${await crearSesionPasada(perfilId, ini, min)}`);
      }} />
    </main>
  );
}

export function HojaCarpeta({ estado, onCerrar, onGuardar, onBorrar }: {
  estado: { id: string | null; nombre: string } | null; onCerrar: () => void; onGuardar: (n: string) => void; onBorrar: () => void;
}) {
  const [nombre, setNombre] = useState("");
  const [abierta, setAbierta] = useState<string | null>(null);
  if (estado && abierta !== (estado.id ?? "nueva")) { setAbierta(estado.id ?? "nueva"); setNombre(estado.nombre); }
  if (!estado && abierta) setAbierta(null);
  return (
    <Hoja abierta={!!estado} onCerrar={onCerrar} titulo={estado?.id ? "Carpeta" : "Nueva carpeta"}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (nombre.trim()) onGuardar(nombre.trim()); }}>
        <label className="campo"><span>Nombre</span>
          <input className="entrada" name="carpeta" autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Fuerza, Torso/pierna…" required /></label>
        <button className="btn btn-primario btn-ancho" type="submit">{estado?.id ? "Guardar" : "Crear carpeta"}</button>
        {estado?.id && <button type="button" className="btn btn-texto peligro" onClick={onBorrar}><Icono n="papelera" tam={18} />Borrar carpeta (las rutinas se quedan)</button>}
      </form>
    </Hoja>
  );
}

/** Al crear, borrar o mover una rutina, el resto se recoloca en vez de saltar. */
export const ListaRutinas = ({ children }: { children: ReactNode }) => <AnimatePresence mode="popLayout" initial={false}>{children}</AnimatePresence>;

/** Lo que se ve de una rutina en su tarjeta: sus primeros ejercicios. */
export function resumenRutina(r: Rutina, catalogo: Catalogo) {
  const nombres = r.ejercicios.map((e) => catalogo.porId.get(e.ejercicioId)?.nombre).filter(Boolean);
  return nombres.length ? nombres.slice(0, 4).join(", ") + (nombres.length > 4 ? ` y ${nombres.length - 4} más` : "") : "Sin ejercicios todavía";
}
