import { calcularRecords, e1rm, type Ejercicio, evolucion, numero, type PuntoEvolucion } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { NOMBRE_REGISTRO, urlMedia } from "./catalogo/catalogo";
import { useUrlMedia } from "./catalogo/media";
import { Miniatura } from "./ListaEjercicios";
import { guardarPref, historialEjercicio, prefDe } from "../db/acciones";
import { useEstado } from "../estado";
import { Cuerpo } from "../ui/Cuerpo";
import { GraficaLinea } from "../ui/GraficaLinea";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { CorregirPesos } from "./CorregirPesos";
import { textoSerie } from "./Entreno";
import { LigaDeFicha } from "./ligas/LigaDeFicha";
import { PasarSeries } from "./PasarSeries";
import { Subpestanas } from "../ui/Subpestanas";
import { Cambio } from "../ui/Cambio";
import { Demostracion } from "./tresd/Demostracion";

export function Media({ e }: { e: Ejercicio }) {
  const propia = useUrlMedia(e.media?.imagen?.startsWith("usuario:") ? e.media.imagen : null);
  if (!e.media) return null;
  const src = e.media.animacion ?? e.media.imagen;
  const url = src.startsWith("usuario:") ? propia : urlMedia(src);
  return (
    <figure className="media">
      <div className={`media-panel media-${e.media.fondo}`}>
        {!url ? null : e.media.video
          ? <video src={url} controls muted loop playsInline autoPlay preload="metadata" aria-label={`Vídeo: ${e.nombre}`} />
          : <img src={url} alt={`Demostración: ${e.nombre}`} width={e.media.w} height={e.media.h} decoding="async"
          style={e.media.fondo === "blanco" ? { width: 216, height: 216 } : undefined} />}
      </div>
    </figure>
  );
}

type Pestana = "como" | "progreso" | "historial" | "records";
const PESTANAS = [["como", "Técnica"], ["progreso", "Progreso"], ["historial", "Historial"], ["records", "Récords"]] as const;
const indice = (k: Pestana) => PESTANAS.findIndex(([p]) => p === k);

export function Ficha() {
  const { id = "" } = useParams();
  const { catalogo, perfilId } = useEstado();
  const nav = useNavigate();
  const e = catalogo.porId.get(id);
  const [params] = useSearchParams();
  const [{ pestana, sentido }, setPestana] = useState<{ pestana: Pestana; sentido: number }>(() => ({
    pestana: PESTANAS.some(([k]) => k === params.get("ver")) ? params.get("ver") as Pestana : "como", sentido: 0,
  }));
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState("");
  const pref = useLiveQuery(() => prefDe(perfilId, id), [perfilId, id]);
  const hist = useLiveQuery(() => historialEjercicio(perfilId, id), [perfilId, id]);

  if (!e) return <main className="pagina"><p>Ese ejercicio no existe.</p><Link to="/gym?ver=ejercicios">Volver a ejercicios</Link></main>;
  const tax = catalogo.taxonomia;
  const rec = hist ? calcularRecords(hist.map((h) => h.series)) : null;
  const conPeso = e.registro === "peso_reps" || e.registro === "lastre";
  const variantes = catalogo.variantes(e);
  const regs = (ms: string[]) => Object.fromEntries(ms.flatMap((m) => tax.musculos[m]?.regiones ?? []).map((r) => [r, 4]));
  const regsSec = (ms: string[]) => Object.fromEntries(ms.flatMap((m) => tax.musculos[m]?.regiones ?? []).map((r) => [r, 2]));

  return (
    <main className="pagina ficha">
      <header className="cab-barra">
        <button className="icono-btn" onClick={() => (history.length > 1 ? nav(-1) : nav("/gym?ver=ejercicios"))} aria-label="Volver"><Icono n="izq" /></button>
        <span className="crece" />
        {e.origen === "usuario"
          ? <Link className="icono-btn" to={`/ejercicios/${e.id}/editar`} aria-label="Editar ejercicio"><Icono n="editar" /></Link>
          : <Link className="icono-btn" to={`/ejercicios/nuevo?desde=${e.id}`} aria-label="Duplicar como ejercicio propio"><Icono n="copiar" /></Link>}
        <button className={`icono-btn ${pref?.favorito ? "favorito" : ""}`} aria-pressed={!!pref?.favorito}
          aria-label={pref?.favorito ? "Quitar de favoritos" : "Añadir a favoritos"}
          onClick={() => guardarPref(perfilId, id, { favorito: pref?.favorito ? 0 : 1 })}>
          <Icono n="estrella" relleno={!!pref?.favorito} />
        </button>
      </header>

      <h1 className="ficha-nombre">{e.nombre}</h1>
      <Demostracion e={e} sin3d={<Media e={e} />} />
      <p className="sec ficha-alias" lang="en">{e.alias.map((a) => a[0]!.toUpperCase() + a.slice(1)).join(", ")}</p>
      <div className="chips chips-info">
        <span className="chip">{e.material}</span>
        <span className="chip">{NOMBRE_REGISTRO[e.registro]}</span>
        {e.dificultad && <span className="chip">{e.dificultad[0]!.toUpperCase() + e.dificultad.slice(1)}</span>}
        {e.unilateral && <span className="chip">Unilateral</span>}
      </div>

      {conPeso && rec && rec.pesoMax > 0 && (
        <div className="marcas" aria-label="Tus marcas">
          <div><b className="num rec">{numero(rec.e1rm, 1)} kg</b><span>1RM estimado</span></div>
          <div><b className="num">{numero(rec.pesoMax)} kg</b><span>Peso máximo</span></div>
          <div><b className="num">{rec.mejorSerie ? `${numero(rec.mejorSerie.kg)} × ${rec.mejorSerie.reps}` : "–"}</b><span>Mejor serie</span></div>
        </div>
      )}

      {hist && hist.length > 0 && <LigaDeFicha e={e} hist={hist} />}

      <div className="nota-ficha">
        <Icono n="nota" className="tenue" />
        <p className={pref?.nota ? "" : "sec"}>{pref?.nota || "Sin notas. Apunta aquí la altura del asiento, el agarre…"}</p>
        <button className="btn-texto" onClick={() => { setBorrador(pref?.nota ?? ""); setEditando(true); }}>{pref?.nota ? "Editar" : "Añadir"}</button>
      </div>

      <Subpestanas etiqueta="Sección" valor={pestana} opciones={PESTANAS.map(([k, t]) => [k, t] as [Pestana, string])}
        onElegir={(k) => setPestana({ pestana: k, sentido: Math.sign(indice(k) - indice(pestana)) })} />

      <Cambio clave={pestana} sentido={sentido}>
        {pestana === "como" && (
          <section className="ficha-sec">
            {e.descripcion && <p className="lectura">{e.descripcion}</p>}
            {e.pasos.length > 0 ? (
              <ol className="pasos">{e.pasos.map((p, i) => <li key={i}>{p}</li>)}</ol>
            ) : <p className="sec">Este ejercicio no trae instrucciones.</p>}
            {e.consejos.length > 0 && (<><h2 className="h2">Consejos</h2><ul className="consejos">{e.consejos.map((c, i) => <li key={i}>{c}</li>)}</ul></>)}
            {(e.principal.length > 0 || e.secundarios.length > 0) && (
              <>
                <h2 className="h2">Músculos</h2>
                <div className="musculos">
                  <Cuerpo niveles={regs(e.principal)} secundarios={regsSec(e.secundarios)} ancho={84}
                    etiqueta={`Músculos trabajados: ${[...e.principal, ...e.secundarios].map((m) => tax.musculos[m]?.nombre).join(", ")}`} />
                  <dl>
                    {e.principal.length > 0 && <><dt>Principal</dt>{e.principal.map((m) => <dd key={m}><i style={{ background: "var(--rampa-4)" }} />{tax.musculos[m]?.nombre}</dd>)}</>}
                    {e.secundarios.length > 0 && <><dt>Secundarios</dt>{e.secundarios.map((m) => <dd key={m}><i style={{ background: "var(--rampa-2)" }} />{tax.musculos[m]?.nombre}</dd>)}</>}
                  </dl>
                </div>
              </>
            )}
            {variantes.length > 0 && (
              <>
                <h2 className="h2">Variantes</h2>
                <ul className="filas">
                  {variantes.slice(0, 12).map((v) => (
                    <li key={v.id} className="fila-ej"><Link className="fila-ej-btn" to={`/ejercicios/${v.id}`} replace>
                      <Miniatura e={v} /><span className="fila-ej-texto"><span className="fila-ej-nombre">{v.nombre}</span><span className="sec">{v.material}</span></span>
                    </Link></li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}

        {pestana === "progreso" && (
          <section className="ficha-sec">
            <Progreso puntos={hist ? evolucion(hist.map((h) => ({ fecha: h.sesion.inicio, series: h.series }))) : []} conPeso={conPeso} />
          </section>
        )}

        {pestana === "historial" && (
          <section className="ficha-sec">
            {!hist?.length ? <p className="sec">Aún no has hecho este ejercicio.</p> : (<>
              <div className="hist-acciones">
                <CorregirPesos e={e} hist={hist} />
                <PasarSeries e={e} hist={hist} />
              </div>
              <ul className="hist-ej">
                {[...hist].reverse().map(({ sesion, series }) => (
                  <li key={series[0]!.id}>
                    <Link to={`/historial/${sesion.id}`} className="hist-ej-cab">
                      <b>{new Date(sesion.inicio).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</b>
                      <span className="sec">{sesion.nombre}</span>
                    </Link>
                    <ol className="hist-series">
                      {series.map((s, i) => <li key={s.id}><span className="sec">{s.tipo === "calentamiento" ? "C" : i + 1}</span><span className="num">{textoSerie(s, e.registro)}</span>
                        {conPeso && s.kg && s.reps && s.tipo !== "calentamiento" ? <span className="sec num">1RM {numero(e1rm(s.kg, s.reps), 1)}</span> : <span />}</li>)}
                    </ol>
                  </li>
                ))}
              </ul>
            </>)}
          </section>
        )}

        {pestana === "records" && (
          <section className="ficha-sec">
            {!rec || rec.pesoMax === 0 ? <p className="sec">Los récords aparecerán cuando registres series con peso.</p> : (
              <dl className="records">
                <div><dt>Peso máximo</dt><dd className="num">{numero(rec.pesoMax)} kg</dd></div>
                <div><dt>Mejor 1RM estimado</dt><dd className="num">{numero(rec.e1rm, 1)} kg</dd></div>
                <div><dt>Mejor serie</dt><dd className="num">{rec.mejorSerie ? `${numero(rec.mejorSerie.kg)} kg × ${rec.mejorSerie.reps}` : "–"}</dd></div>
                <div><dt>Mayor volumen en una sesión</dt><dd className="num">{numero(rec.volumenSesion, 0)} kg</dd></div>
                {([1, 3, 5, 10] as const).map((n) => <div key={n}><dt>{n}RM</dt><dd className="num">{rec.rm[n] ? `${numero(rec.rm[n])} kg` : "–"}</dd></div>)}
              </dl>
            )}
            <p className="sec nota-pie">1RM estimado con la fórmula de Epley: kg × (1 + reps / 30).</p>
          </section>
        )}
      </Cambio>

      <Hoja abierta={editando} onCerrar={() => setEditando(false)} titulo="Nota del ejercicio">
        <label className="solo-lector" htmlFor="nota-ej">Nota</label>
        <textarea id="nota-ej" name="nota" autoComplete="off" className="area" rows={4} value={borrador} onChange={(ev) => setBorrador(ev.target.value)}
          placeholder="Altura del asiento, agarre, banco…" />
        <button className="btn btn-primario btn-ancho" onClick={async () => { await guardarPref(perfilId, id, { nota: borrador.trim() }); setEditando(false); }}>Guardar nota</button>
      </Hoja>
    </main>
  );
}


type Metrica = "e1rm" | "pesoMax" | "volumen" | "reps";
const METRICAS: Record<Metrica, string> = { e1rm: "1RM estimado", pesoMax: "Peso máximo", volumen: "Volumen", reps: "Repeticiones" };
const RANGOS = [[90, "3 meses"], [180, "6 meses"], [365, "1 año"], [0, "Todo"]] as const;

function Progreso({ puntos, conPeso }: { puntos: PuntoEvolucion[]; conPeso: boolean }) {
  const [metrica, setMetrica] = useState<Metrica>(conPeso ? "e1rm" : "reps");
  const [dias, setDias] = useState<number>(0);
  const [tabla, setTabla] = useState(false);
  const desde = dias ? Date.now() - dias * 864e5 : 0;
  const ps = puntos.filter((p) => p.fecha >= desde);
  const opciones: Metrica[] = conPeso ? ["e1rm", "pesoMax", "volumen"] : ["reps"];
  const fmtY = (n: number) => (metrica === "reps" ? numero(n, 0) : metrica === "volumen" ? `${numero(n, 0)}` : `${numero(n, 1)}`);
  const unidad = metrica === "reps" ? "reps" : "kg";
  const corto = (t: number) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  const largo = (t: number) => new Date(t).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  if (!puntos.length) return <p className="sec">Cuando registres este ejercicio, aquí verás cómo evoluciona.</p>;
  const primero = ps[0], ultimo = ps.at(-1);
  const cambio = primero && ultimo && ps.length > 1 ? ultimo[metrica] - primero[metrica] : null;
  return (
    <>
      {opciones.length > 1 && (
        <div className="chips" role="radiogroup" aria-label="Qué medir">
          {opciones.map((m) => <button key={m} className="chip" role="radio" aria-checked={metrica === m} onClick={() => setMetrica(m)}>{METRICAS[m]}</button>)}
        </div>
      )}
      <div className="chips chips-rango" role="radiogroup" aria-label="Fechas">
        {RANGOS.map(([d, t]) => <button key={d} className="chip" role="radio" aria-checked={dias === d} onClick={() => setDias(d)}>{t}</button>)}
      </div>
      <h2 className="h2 titulo-grafica">{METRICAS[metrica]} ({unidad})</h2>
      {cambio != null && <p className="sec">{cambio === 0 ? "Sin cambios" : `${cambio > 0 ? "+" : "−"}${fmtY(Math.abs(cambio))} ${unidad}`} desde {corto(primero!.fecha)}</p>}
      {ps.length === 0 ? <p className="sec">No hay sesiones en estas fechas.</p> : (
        <>
          <GraficaLinea puntos={ps.map((p) => ({ x: p.fecha, y: p[metrica] }))} etiqueta={`${METRICAS[metrica]} en ${unidad}`}
            fmtY={fmtY} fmtX={corto} fmtXLargo={largo} />
          {ps.length === 1 && <p className="sec">Con una sola sesión aún no hay tendencia.</p>}
          <button className="btn-texto" onClick={() => setTabla((v) => !v)} aria-expanded={tabla}>{tabla ? "Ocultar datos" : "Ver datos en tabla"}</button>
          {tabla && (
            <table className="tabla-datos">
              <thead><tr><th scope="col">Fecha</th><th scope="col">{METRICAS[metrica]}</th></tr></thead>
              <tbody>{[...ps].reverse().map((p) => <tr key={p.fecha}><td>{largo(p.fecha)}</td><td className="num">{fmtY(p[metrica])} {unidad}</td></tr>)}</tbody>
            </table>
          )}
        </>
      )}
    </>
  );
}
