import type { Rutina } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "motion/react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  borrarCarpeta, borrarRutina, compartirFichero, crearCarpeta, crearRutina, duplicarRutina, exportarRutina, guardarRutina,
  importarRutina, renombrarCarpeta, restaurarRutina, rutinasDe,
} from "../db/rutinas";
import { useEstado } from "../estado";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { transicion } from "../ui/movimiento";
import { HojaCarpeta, ListaRutinas, resumenRutina } from "./Entrenar";
import { Historial } from "./Historial";

/**
 * Gym › Rutinas: aquí se crean y se editan las rutinas y sus carpetas; empezar es cosa de «+ › Entrenar».
 * Debajo, los últimos entrenos.
 */
export function Rutinas() {
  const { perfilId, catalogo } = useEstado();
  const nav = useNavigate();
  const avisar = useAvisos();
  const datos = useLiveQuery(() => rutinasDe(perfilId), [perfilId]);
  const [menu, setMenu] = useState<Rutina | null>(null);
  const [mover, setMover] = useState<Rutina | null>(null);
  const [carpetaEdit, setCarpetaEdit] = useState<{ id: string | null; nombre: string } | null>(null);
  const fichero = useRef<HTMLInputElement>(null);

  const tarjeta = (r: Rutina) => (
    <motion.li key={r.id} className="rutina rutina-editable" layout="position" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }} transition={transicion.rapida}>
      <Link className="rutina-texto" to={`/rutinas/${r.id}`} aria-label={`Editar ${r.nombre}`}><b>{r.nombre}</b><span className="sec">{resumenRutina(r, catalogo)}</span></Link>
      <button className="icono-btn" onClick={() => setMenu(r)} aria-label={`Opciones de ${r.nombre}`}><Icono n="puntos" /></button>
    </motion.li>
  );

  const nueva = async (carpetaId: string | null = null) => nav(`/rutinas/${await crearRutina(perfilId, { carpetaId })}`);
  const sinCarpeta = datos?.rutinas.filter((r) => !r.carpetaId || !datos.carpetas.some((c) => c.id === r.carpetaId)) ?? [];

  return (
    <div className="gym-rutinas">
      <section aria-labelledby="tus-rutinas">
        <div className="seccion-cab">
          <h2 id="tus-rutinas" className="h2">Tus rutinas</h2>
          <div className="seccion-acciones">
            <button className="icono-btn" onClick={() => nueva()} aria-label="Nueva rutina" title="Nueva rutina"><Icono n="mas" tam={22} /></button>
            <button className="icono-btn" onClick={() => setCarpetaEdit({ id: null, nombre: "" })} aria-label="Nueva carpeta" title="Nueva carpeta"><Icono n="carpeta" tam={22} /></button>
            <button className="icono-btn" onClick={() => fichero.current?.click()} aria-label="Importar rutina" title="Importar rutina"><Icono n="subir" tam={22} /></button>
            <input ref={fichero} type="file" accept="application/json,.json" hidden onChange={async (ev) => {
              const f = ev.target.files?.[0];
              ev.target.value = "";
              if (!f) return;
              try {
                const r = await importarRutina(JSON.parse(await f.text()), perfilId, catalogo);
                avisar({ texto: r.omitidos ? `Rutina importada. ${r.omitidos} ejercicios no existen aquí y se han omitido.` : "Rutina importada.", ms: 6000 });
              } catch (e) { avisar({ texto: e instanceof Error ? e.message : "No se pudo leer el archivo." }); }
            }} />
          </div>
        </div>
        {datos && !datos.rutinas.length && <p className="sec vacio-texto">Crea tu primera rutina con el +, o guarda como rutina un entreno de los de abajo.</p>}
        {datos?.carpetas.map((c) => {
          const rs = datos.rutinas.filter((r) => r.carpetaId === c.id);
          return (
            <section key={c.id} className="carpeta">
              <div className="carpeta-cab">
                <h3><Icono n="carpeta" tam={18} />{c.nombre}</h3>
                <button className="btn-texto" onClick={() => setCarpetaEdit({ id: c.id, nombre: c.nombre })} aria-label={`Editar carpeta ${c.nombre}`}><Icono n="editar" tam={18} /></button>
              </div>
              {rs.length ? <ul className="rutinas"><ListaRutinas>{rs.map((r) => tarjeta(r))}</ListaRutinas></ul> : (
                <button className="btn-texto" onClick={() => nueva(c.id)}><Icono n="mas" tam={18} />Añadir una rutina aquí</button>
              )}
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

      <section aria-labelledby="ultimos-entrenos" className="rutinas-historial">
        <h2 id="ultimos-entrenos" className="h2">Últimos entrenos</h2>
        <Historial />
      </section>

      <Hoja abierta={!!menu} onCerrar={() => setMenu(null)} titulo={menu?.nombre ?? ""}>
        {menu && (
          <ul className="menu">
            <li><button onClick={() => { setMenu(null); nav(`/rutinas/${menu.id}`); }}><Icono n="editar" />Editar</button></li>
            <li><button onClick={async () => { const r = menu; setMenu(null); const id = await duplicarRutina(perfilId, r.id); if (id) nav(`/rutinas/${id}`); }}>
              <Icono n="copiar" />Duplicar</button></li>
            <li><button onClick={async () => {
              const r = menu; setMenu(null);
              const como = await compartirFichero(`${r.nombre.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "rutina"}.opengains.json`, JSON.stringify(exportarRutina(r, catalogo), null, 1));
              if (como === "descargado") avisar({ texto: "Rutina guardada como archivo. Pásala a quien quieras e impórtala desde Gym › Rutinas." });
            }}><Icono n="compartir" />Compartir como archivo</button></li>
            <li><button onClick={() => { setMover(menu); setMenu(null); }}><Icono n="carpeta" />Mover a carpeta</button></li>
            <li><button className="peligro" onClick={async () => {
              const r = menu; setMenu(null); await borrarRutina(r.id);
              avisar({ texto: "Rutina eliminada.", accion: { etiqueta: "Deshacer", fn: () => restaurarRutina(r.id) }, ms: 6000 });
            }}><Icono n="papelera" />Eliminar</button></li>
          </ul>
        )}
      </Hoja>
      <Hoja abierta={!!mover} onCerrar={() => setMover(null)} titulo="Mover a carpeta">
        <ul className="opciones">
          <li><button className={!mover?.carpetaId ? "activa" : ""} onClick={async () => { if (mover) await guardarRutina(mover.id, { carpetaId: null }); setMover(null); }}>Sin carpeta</button></li>
          {datos?.carpetas.map((c) => (
            <li key={c.id}><button className={mover?.carpetaId === c.id ? "activa" : ""} onClick={async () => { if (mover) await guardarRutina(mover.id, { carpetaId: c.id }); setMover(null); }}>{c.nombre}</button></li>
          ))}
        </ul>
      </Hoja>
      <HojaCarpeta estado={carpetaEdit} onCerrar={() => setCarpetaEdit(null)}
        onGuardar={async (nombre) => { if (carpetaEdit?.id) await renombrarCarpeta(carpetaEdit.id, nombre); else await crearCarpeta(perfilId, nombre); setCarpetaEdit(null); }}
        onBorrar={async () => { if (carpetaEdit?.id) await borrarCarpeta(carpetaEdit.id); setCarpetaEdit(null); }} />
    </div>
  );
}

