import { type Ejercicio, type Registro, uuidv7 } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { NOMBRE_REGISTRO } from "./catalogo/catalogo";
import { useUrlMedia } from "./catalogo/media";
import { db, type EjercicioUsuario } from "../db/db";
import { useEstado } from "../estado";
import { useAvisos } from "../ui/Avisos";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";

const REGISTROS: Registro[] = ["peso_reps", "reps", "lastre", "asistencia", "tiempo", "distancia_tiempo"];
const MAX_MB = 40;

/** Crear, editar o duplicar un ejercicio propio, con foto o vídeo grabado desde el móvil. */
export function EjercicioEditor() {
  const { id } = useParams();
  const [q] = useSearchParams();
  const desde = q.get("desde");
  const { catalogo, perfilId } = useEstado();
  const tax = catalogo.taxonomia;
  const nav = useNavigate();
  const avisar = useAvisos();
  const existente = useLiveQuery(async () => (id ? (await db.ejerciciosUsuario.get(id)) ?? null : null), [id]);
  const [f, setF] = useState<Ejercicio | null>(null);
  const [fichero, setFichero] = useState<File | null>(null);
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [quitarMedia, setQuitarMedia] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const previa = useUrlMedia(!fichero && !quitarMedia && mediaId ? `usuario:${mediaId}` : null);
  const [previaFichero, setPreviaFichero] = useState<string | null>(null);

  useEffect(() => {
    if (f) return;
    if (id && existente) { setF(existente); setMediaId(existente.mediaId); return; }
    if (id) return;
    const base = desde ? catalogo.porId.get(desde) : undefined;
    setF(base ? { ...structuredClone(base), id: "", origen: "usuario", nombre: `${base.nombre} (mío)`, tipo: "fuerza", estilo: null, grupo: base.grupo, atribucion: base.atribucion }
      : { id: "", origen: "usuario", nombre: "", alias: [], tipo: "fuerza", registro: "peso_reps", principal: [], secundarios: [], regiones_extra: [],
        articulaciones: [], material: "Peso corporal", dificultad: null, unilateral: false, estilo: null, descripcion: null, pasos: [], consejos: [],
        media: null, atribucion: "Ejercicio propio" });
  }, [id, existente, desde, catalogo, f]);
  useEffect(() => {
    if (!fichero) { setPreviaFichero(null); return; }
    const u = URL.createObjectURL(fichero);
    setPreviaFichero(u);
    return () => URL.revokeObjectURL(u);
  }, [fichero]);

  if (id && existente === null) return <main className="pagina"><p>Este ejercicio no existe.</p></main>;
  if (!f) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  const set = (c: Partial<Ejercicio>) => setF({ ...f, ...c });
  const materiales = [...new Set(tax.materiales.flatMap((m) => m.split(", ")))].sort((a, b) => a.localeCompare(b, "es"));
  const verPrevia = previaFichero ?? (quitarMedia ? null : previa);
  const esVideo = fichero ? fichero.type.startsWith("video/") : !!f.media?.video;

  const guardar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!f.nombre.trim()) return;
    const nuevoId = id ?? `u-${uuidv7()}`;
    let mid = quitarMedia ? null : mediaId;
    if (fichero) {
      mid = uuidv7();
      await db.medias.put({ id: mid, blob: fichero, tipo: fichero.type, actualizado: Date.now() });
    }
    if ((fichero || quitarMedia) && mediaId) await db.medias.delete(mediaId);
    const media = mid ? { imagen: `usuario:${mid}`, w: 480, h: 480, fondo: "foto" as const, video: esVideo }
      : desde && !id ? f.media : null;
    const e: EjercicioUsuario = {
      ...f, id: nuevoId, origen: "usuario", nombre: f.nombre.trim(), perfilId, mediaId: mid, media,
      secundarios: f.secundarios.filter((m) => !f.principal.includes(m)),
      pasos: f.pasos.map((p) => p.trim()).filter(Boolean), actualizado: Date.now(),
    };
    await db.ejerciciosUsuario.put(e);
    avisar({ texto: id ? "Ejercicio guardado." : "Ejercicio creado." });
    nav(`/ejercicios/${nuevoId}`, { replace: true });
  };

  return (
    <main className="pagina editor-ej">
      <header className="cab-barra">
        <button className="icono-btn" onClick={() => nav(-1)} aria-label="Cancelar"><Icono n="x" /></button>
      </header>
      <h1 className="titulo-detalle">{id ? "Editar ejercicio" : desde ? "Duplicar ejercicio" : "Ejercicio nuevo"}</h1>
      <form className="form" onSubmit={guardar}>
        <label className="campo"><span>Nombre</span>
          <input className="entrada" name="nombre" autoComplete="off" required value={f.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Press en máquina del gimnasio…" /></label>

        <label className="campo"><span>Cómo se registra</span>
          <select className="entrada" name="registro" aria-label="Cómo se registra" value={f.registro} onChange={(e) => set({ registro: e.target.value as Registro })}>
            {REGISTROS.map((r) => <option key={r} value={r}>{NOMBRE_REGISTRO[r]}</option>)}
          </select></label>

        <label className="campo"><span>Músculo principal</span>
          <select className="entrada" name="principal" aria-label="Músculo principal" value={f.principal[0] ?? ""} onChange={(e) => set({ principal: e.target.value ? [e.target.value] : [] })}>
            <option value="">Sin indicar</option>
            {Object.entries(tax.musculos).map(([k, m]) => <option key={k} value={k}>{m.nombre}</option>)}
          </select></label>

        <fieldset className="campo">
          <legend>Músculos secundarios</legend>
          <div className="chips chips-info">
            {Object.entries(tax.musculos).filter(([k]) => !f.principal.includes(k)).map(([k, m]) => (
              <button type="button" key={k} className="chip" aria-pressed={f.secundarios.includes(k)}
                onClick={() => set({ secundarios: f.secundarios.includes(k) ? f.secundarios.filter((x) => x !== k) : [...f.secundarios, k] })}>
                {m.nombre.split(" (")[0]}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="campo"><span>Material</span>
          <select className="entrada" name="material" aria-label="Material" value={f.material.split(", ")[0]} onChange={(e) => set({ material: e.target.value })}>
            {materiales.map((m) => <option key={m} value={m}>{m}</option>)}
          </select></label>

        <label className="interruptor fila-form"><span>Se hace con un lado cada vez</span>
          <input type="checkbox" role="switch" checked={f.unilateral} onChange={(e) => set({ unilateral: e.target.checked })} /></label>

        <label className="campo"><span>Pasos (uno por línea)</span>
          <textarea className="area" name="pasos" autoComplete="off" rows={4} value={f.pasos.join("\n")}
            onChange={(e) => set({ pasos: e.target.value.split("\n") })} placeholder="Altura del asiento en 4…" /></label>

        <div className="campo">
          <span>Foto o vídeo</span>
          {verPrevia && (
            <div className="media-panel media-foto previa">
              {esVideo ? <video src={verPrevia} controls muted playsInline preload="metadata" /> : <img src={verPrevia} alt="Vista previa" />}
            </div>
          )}
          <label className="btn btn-sec btn-ancho subir-media">
            <Icono n="camara" />{verPrevia ? "Cambiar foto o vídeo" : "Hacer o elegir foto o vídeo"}
            <input type="file" accept="image/*,video/*" className="solo-lector" onChange={(e) => {
              const x = e.target.files?.[0];
              e.target.value = "";
              if (!x) return;
              if (x.size > MAX_MB * 1048576) { avisar({ texto: `El archivo pesa más de ${MAX_MB} MB. Graba un vídeo más corto.` }); return; }
              setFichero(x); setQuitarMedia(false);
            }} />
          </label>
          {verPrevia && <button type="button" className="btn-texto" onClick={() => { setFichero(null); setQuitarMedia(true); }}>Quitar foto o vídeo</button>}
          <span className="sec">Se guarda solo en este móvil. No va en la copia JSON.</span>
        </div>

        <button className="btn btn-primario btn-ancho" type="submit">{id ? "Guardar cambios" : "Crear ejercicio"}</button>
        {id && <button type="button" className="btn btn-texto peligro" onClick={() => setBorrar(true)}><Icono n="papelera" tam={18} />Eliminar ejercicio</button>}
      </form>

      <Hoja abierta={borrar} onCerrar={() => setBorrar(false)} titulo="¿Eliminar este ejercicio?">
        <p>Desaparecerá de la lista. Los entrenos donde lo usaste se conservan.</p>
        <button className="btn btn-peligro btn-ancho" onClick={async () => {
          if (!id) return;
          await db.ejerciciosUsuario.update(id, { borrado: 1, actualizado: Date.now() });
          nav("/gym?ver=ejercicios", { replace: true });
        }}>Eliminar ejercicio</button>
        <button className="btn btn-sec btn-ancho" onClick={() => setBorrar(false)}>Cancelar</button>
      </Hoja>
    </main>
  );
}
