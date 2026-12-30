import { duracion, type Rutina, type RutinaEjercicio } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { ListaEjercicios, Miniatura } from "./ListaEjercicios";
import { borrarRutina, guardarRutina, restaurarRutina, rutinasDe } from "../db/rutinas";
import { db } from "../db/db";
import { useEstado } from "../estado";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";

const DESCANSOS = [null, 0, 30, 45, 60, 90, 120, 150, 180, 240];
const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

export function RutinaEditor() {
  const { id = "" } = useParams();
  const { perfilId, catalogo } = useEstado();
  const avisar = useAvisos();
  const volver = useVolver("/gym?ver=rutinas");
  const guardada = useLiveQuery(async () => { const x = await db.rutinas.get(id); return x && !x.borrado ? x : null; }, [id]);
  const otras = useLiveQuery(() => rutinasDe(perfilId), [perfilId]);
  const [r, setR] = useState<Rutina | null>(null);
  const [anadir, setAnadir] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendiente = useRef<Rutina | null>(null);
  const volcar = () => { const n = pendiente.current; if (!n) return; pendiente.current = null; const { id: _id, ...resto } = n; void guardarRutina(n.id, resto); };

  useEffect(() => { if (guardada && (!r || r.id !== guardada.id)) setR(guardada); }, [guardada, r]);
  // Autoguardado: 300 ms después del último cambio
  const cambiar = (c: Partial<Rutina>) => {
    setR((prev) => {
      if (!prev) return prev;
      const n = { ...prev, ...c };
      if (temporizador.current) clearTimeout(temporizador.current);
      // Se guarda la rutina entera: así ningún cambio rápido anterior se pierde al reiniciar el temporizador.
      pendiente.current = n;
      temporizador.current = setTimeout(volcar, 300);
      return n;
    });
  };
  // Al salir (Listo, atrás o Empezar) se guarda lo pendiente al momento.
  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current); volcar(); }, []);

  if (guardada === null && !r) return <main className="pagina"><p>Esta rutina no existe.</p><Link to="/gym?ver=rutinas">Volver a Rutinas</Link></main>;
  if (!r) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;

  const ej = (i: number, c: Partial<RutinaEjercicio>) => cambiar({ ejercicios: r.ejercicios.map((e, j) => (j === i ? { ...e, ...c } : e)) });
  const mover = (i: number, d: -1 | 1) => {
    const l = [...r.ejercicios];
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j]!, l[i]!];
    cambiar({ ejercicios: l });
  };

  return (
    <main className="pagina editor-rutina">
      <header className="cab-barra">
        <button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
        <button className="btn btn-primario btn-peq" onClick={volver}>Listo</button>
      </header>
      <label className="solo-lector" htmlFor="nombre-rutina">Nombre de la rutina</label>
      <input id="nombre-rutina" className="entrada titulo-editable" name="nombre-rutina" autoComplete="off" value={r.nombre}
        onChange={(e) => cambiar({ nombre: e.target.value })} onBlur={(e) => { if (!e.target.value.trim()) cambiar({ nombre: "Rutina" }); }} />
      <p className="sec">Se guarda sola. {r.ejercicios.length === 1 ? "1 ejercicio" : `${r.ejercicios.length} ejercicios`}.</p>

      <ol className="editor-ejercicios">
        {r.ejercicios.map((x, i) => {
          const e = catalogo.porId.get(x.ejercicioId);
          if (!e) return <li key={i} className="sec">Ejercicio no disponible ({x.ejercicioId}).</li>;
          const tiempo = e.registro === "tiempo" || e.registro === "distancia_tiempo";
          const peso = e.registro === "peso_reps" || e.registro === "lastre";
          return (
            <li key={`${x.ejercicioId}-${i}`} className="ed-ej">
              <div className="ed-cab">
                <Miniatura e={e} tam={40} />
                <b className="crece">{e.nombre}</b>
                <button className="icono-btn" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir ${e.nombre}`}><Icono n="arriba" /></button>
                <button className="icono-btn" onClick={() => mover(i, 1)} disabled={i === r.ejercicios.length - 1} aria-label={`Bajar ${e.nombre}`}><Icono n="abajo" /></button>
                <button className="icono-btn peligro" onClick={() => cambiar({ ejercicios: r.ejercicios.filter((_, j) => j !== i) })} aria-label={`Quitar ${e.nombre}`}><Icono n="x" /></button>
              </div>
              <div className="ed-campos">
                <div className="ed-campo">
                  <span id={`s-${i}`}>Series</span>
                  <div className="paso" role="group" aria-labelledby={`s-${i}`}>
                    <button onClick={() => ej(i, { series: Math.max(1, x.series - 1) })} aria-label="Una serie menos"><Icono n="menos" tam={18} /></button>
                    <b className="num">{x.series}</b>
                    <button onClick={() => ej(i, { series: Math.min(20, x.series + 1) })} aria-label="Una serie más"><Icono n="mas" tam={18} /></button>
                  </div>
                </div>
                {tiempo ? (
                  <label className="ed-campo"><span>Segundos</span>
                    <input className="entrada num" inputMode="numeric" name={`seg-${i}`} autoComplete="off" value={x.segundos ?? ""} placeholder="45"
                      onChange={(ev) => ej(i, { segundos: num(ev.target.value) })} /></label>
                ) : (
                  <label className="ed-campo"><span>Reps</span>
                    <span className="rango-reps">
                      <input className="entrada num" inputMode="numeric" name={`rmin-${i}`} autoComplete="off" aria-label="Repeticiones mínimas" value={x.repsMin ?? ""} placeholder="8"
                        onChange={(ev) => ej(i, { repsMin: num(ev.target.value) })} />
                      <span aria-hidden="true">–</span>
                      <input className="entrada num" inputMode="numeric" name={`rmax-${i}`} autoComplete="off" aria-label="Repeticiones máximas" value={x.repsMax ?? ""} placeholder="10"
                        onChange={(ev) => ej(i, { repsMax: num(ev.target.value) })} />
                    </span></label>
                )}
                {peso && (
                  <label className="ed-campo"><span>{e.registro === "lastre" ? "+kg" : "kg"}</span>
                    <input className="entrada num" inputMode="decimal" name={`kg-${i}`} autoComplete="off" value={x.kg ?? ""} placeholder="–"
                      onChange={(ev) => ej(i, { kg: num(ev.target.value) })} /></label>
                )}
                <label className="ed-campo"><span>Descanso</span>
                  <select className="entrada" name={`desc-${i}`} aria-label="Descanso" value={x.descanso ?? ""} onChange={(ev) => ej(i, { descanso: ev.target.value === "" ? null : Number(ev.target.value) })}>
                    {DESCANSOS.map((d) => <option key={String(d)} value={d ?? ""}>{d == null ? "El de siempre" : d === 0 ? "Sin descanso" : duracion(d)}</option>)}
                  </select></label>
                {e.unilateral && (
                  <label className="interruptor ed-lados"><span>Por lados</span>
                    <input type="checkbox" role="switch" checked={!!x.porLados} onChange={(ev) => ej(i, { porLados: ev.target.checked })} /></label>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <button className="btn btn-sec btn-ancho" onClick={() => setAnadir(true)}><Icono n="mas" />Añadir ejercicios</button>

      <label className="campo"><span>Carpeta</span>
        <select className="entrada" name="carpeta" aria-label="Carpeta" value={r.carpetaId ?? ""} onChange={(e) => cambiar({ carpetaId: e.target.value || null })}>
          <option value="">Sin carpeta</option>
          {otras?.carpetas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select></label>
      <label className="campo"><span>Nota</span>
        <textarea className="area" name="nota" autoComplete="off" rows={3} value={r.nota ?? ""} onChange={(e) => cambiar({ nota: e.target.value })} placeholder="Cómo progresar, qué cuidar…" /></label>

      <div className="acciones-detalle">
        <button className="btn btn-texto peligro" onClick={async () => {
          await borrarRutina(r.id);
          avisar({ texto: "Rutina eliminada.", accion: { etiqueta: "Deshacer", fn: () => restaurarRutina(r.id) }, ms: 6000 });
          volver();
        }}><Icono n="papelera" tam={18} />Eliminar rutina</button>
      </div>

      <Hoja abierta={anadir} onCerrar={() => setAnadir(false)} titulo="Añadir ejercicios" alta className="hoja-lista">
        <ListaEjercicios onElegir={(ids) => {
          setAnadir(false);
          cambiar({ ejercicios: [...r.ejercicios, ...ids.map((eid): RutinaEjercicio => {
            const e = catalogo.porId.get(eid)!;
            const tiempo = e.registro === "tiempo";
            return { ejercicioId: eid, series: 3, repsMin: tiempo ? null : 8, repsMax: tiempo ? null : 12, kg: null,
              segundos: tiempo ? 30 : null, descanso: null, porLados: false };
          })] });
        }} />
      </Hoja>
    </main>
  );
}
