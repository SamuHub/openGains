import { duracionLarga, numero } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { cargarSesion, participantes, sesionActiva } from "../db/acciones";
import { empezarSesion } from "../db/empezar";
import { eliminarEntreno } from "../db/entreno";
import { recordsDeSesion, totalesDe } from "../db/consultas";
import { rutinaDesdeSesion } from "../db/rutinas";
import { useEstado } from "../estado";
import { Cuerpo, nivelesPorRegion } from "../ui/Cuerpo";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { camposDe, type Foco, textoSerie } from "./Entreno";

export function DetalleSesion() {
  const { id = "" } = useParams();
  const { perfilId, catalogo, ajustes } = useEstado();
  const nav = useNavigate();
  const volver = useVolver("/gym?ver=rutinas");
  const d = useLiveQuery(() => cargarSesion(id), [id]);
  const recs = useLiveQuery(async () => (d ? recordsDeSesion(d, catalogo) : []), [d, catalogo]);
  const [borrar, setBorrar] = useState(false);
  const con = useLiveQuery(async () => (d ? (await participantes(d.sesion.id)).slice(1).map((p) => p.nombre) : []), [d?.sesion.id]) ?? [];
  if (d === undefined) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  if (d === null) return <main className="pagina"><p>Este entreno ya no existe.</p><Link to="/gym?ver=rutinas">Volver a Rutinas</Link></main>;
  const t = totalesDe(d, catalogo, ajustes);
  const { sesion } = d;
  return (
    <main className="pagina">
      <header className="cab-barra">
        <button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button>
        <button className="btn-texto" onClick={() => nav(`/entreno/${sesion.id}`)}><Icono n="editar" tam={18} />Editar</button>
      </header>
      <h1 className="titulo-detalle">{sesion.nombre}</h1>
      <p className="sec">{new Date(sesion.inicio).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}
        {con.length > 0 && <> · con {con.join(" y ")}</>}</p>
      <div className="marcas">
        <div><b className="num">{duracionLarga(((sesion.fin ?? sesion.inicio) - sesion.inicio) / 1000)}</b><span>Duración</span></div>
        <div><b className="num">{numero(t.volumen, 0)} kg</b><span>Volumen</span></div>
        <div><b className="num">{t.series}</b><span>Series</span></div>
      </div>
      {sesion.valoracion ? <p className="sec">Valoración: {sesion.valoracion} de 5</p> : null}
      {sesion.nota && <p className="nota-linea"><Icono n="nota" tam={16} />{sesion.nota}</p>}
      {!!recs?.length && (
        <ul className="lista-records">
          {recs.map((r, i) => <li key={i}><span className="punto-rojo" aria-hidden="true" /><b>{r.ejercicio}</b><span className="num">{numero(r.kg)} kg × {r.reps}</span></li>)}
        </ul>
      )}

      {d.bloques.map((b) => {
        const e = catalogo.porId.get(b.ejercicioId);
        if (!e) return null;
        let n = 0;
        return (
          <section key={b.id} className="det-ej">
            <Link to={`/ejercicios/${e.id}`} className="det-ej-nombre">{e.nombre}</Link>
            <ol className="hist-series">
              {(d.porBloque.get(b.id) ?? []).filter((s) => s.hecha === 1).map((s) => {
                if (s.tipo !== "calentamiento") n++;
                const foco: Foco = { serieId: s.id, campo: camposDe(e, b)[0]!.campo, nuevo: true };
                return (
                  <li key={s.id}>
                    <button className="serie-editable" onClick={() => nav(`/entreno/${sesion.id}`, { state: { foco } })}>
                      <span className="solo-lector">Corregir la serie</span>
                      <span className="sec">{s.tipo === "calentamiento" ? "C" : n}</span><span className="num">{textoSerie(s, e.registro)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}

      {Object.keys(t.musculos).length > 0 && (
        <>
          <h2 className="h2">Músculos de la sesión</h2>
          <Cuerpo niveles={nivelesPorRegion(t.musculos, catalogo.taxonomia, 6)} ancho={130} etiqueta="Mapa muscular de la sesión" />
        </>
      )}

      <div className="acciones-detalle">
        <button className="btn btn-sec btn-ancho" onClick={async () => {
          if (await sesionActiva(perfilId)) return nav("/");
          nav(`/entreno/${await empezarSesion(perfilId, { repetirDe: sesion.id })}`);
        }}><Icono n="repetir" />Repetir este entreno</button>
        <button className="btn btn-sec btn-ancho" onClick={async () => { const rid = await rutinaDesdeSesion(sesion.id); if (rid) nav(`/rutinas/${rid}`); }}>
          <Icono n="copiar" />Guardar como rutina
        </button>
        <button className="btn btn-texto peligro" onClick={() => setBorrar(true)}><Icono n="papelera" tam={18} />Eliminar entreno</button>
      </div>
      <Hoja abierta={borrar} onCerrar={() => setBorrar(false)} titulo="¿Eliminar este entreno?">
        <p>Se borrará del historial y de tus récords.</p>
        <button className="btn btn-peligro btn-ancho" onClick={async () => { await eliminarEntreno(sesion.id); nav("/gym?ver=rutinas", { replace: true }); }}>Eliminar entreno</button>
        <button className="btn btn-sec btn-ancho" onClick={() => setBorrar(false)}>Cancelar</button>
      </Hoja>
    </main>
  );
}
