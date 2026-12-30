import { duracionLarga, numero, vuelta } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate, useParams } from "react-router";
import { ajustesDe, cargarSesion, participantes } from "../db/acciones";
import { editarSesion } from "../db/entreno";
import { recordsDeSesion, totalesDe } from "../db/consultas";
import { resumenSesiones } from "../db/estadisticas";
import { cambiosDeRutina, resolverCambiosRutina } from "../db/rutinas";
import { useAvisos } from "../ui/Avisos";
import { useEstado } from "../estado";
import { Cuerpo, nivelesPorRegion } from "../ui/Cuerpo";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";
import { TarjetaVuelta } from "./Vuelta";

export function Resumen() {
  const { id = "" } = useParams();
  const { catalogo, ajustes, perfilId } = useEstado();
  const nav = useNavigate();
  const d = useLiveQuery(() => cargarSesion(id), [id]);
  const recs = useLiveQuery(async () => (d ? recordsDeSesion(d, catalogo) : []), [d, catalogo]);
  // «Has vuelto»: una semana o más desde el entreno anterior.
  const vueltaTras = useLiveQuery(async () => (d ? vuelta((await resumenSesiones(d.sesion.perfilId, catalogo, d.sesion.inicio - 400 * 864e5, d.sesion.inicio))
    .map((x) => x.fecha), d.sesion.inicio) : null), [d?.sesion.id, d?.sesion.perfilId, d?.sesion.inicio, catalogo]);
  // Modo Pareja: un resumen por participante, cada uno con sus propios ajustes.
  const grupo = useLiveQuery(async () => (d ? participantes(d.sesion.id) : []), [d?.sesion.id]) ?? [];
  const suyos = useLiveQuery(async () => (d && d.sesion.perfilId !== perfilId ? ajustesDe(d.sesion.perfilId) : null), [d?.sesion.perfilId, perfilId]);
  // Rutina con ejercicios añadidos o quitados en el entreno: se ofrece guardar los cambios.
  const cambios = useLiveQuery(async () => (d && d.sesion.perfilId === perfilId ? cambiosDeRutina(d.sesion.id) : null), [d, perfilId]);
  const avisar = useAvisos();
  if (!d) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  const t = totalesDe(d, catalogo, suyos ?? ajustes);
  const orden = [...grupo].sort((a, b) => Number(b.sesion.perfilId === perfilId) - Number(a.sesion.perfilId === perfilId));
  const { sesion } = d;
  const musc = Object.entries(t.musculos).sort((a, b) => b[1] - a[1]);
  return (
    <main className="pagina resumen">
      <p className="sec">Entreno terminado</p>
      <h1 className="titulo-detalle">{sesion.nombre}</h1>
      {orden.length > 1 && (
        <Segmentado rol="tab" etiqueta="Resumen de" valor={sesion.id}
          opciones={orden.map((p) => [p.sesion.id, p.nombre] as const)}
          onElegir={(id) => nav(`/resumen/${id}`, { replace: true })} />
      )}
      {vueltaTras != null && <TarjetaVuelta dias={vueltaTras} />}
      <div className="resumen-cifras">
        <div><b className="num">{duracionLarga(((sesion.fin ?? Date.now()) - sesion.inicio) / 1000)}</b><span>Duración</span></div>
        <div><b className="num">{numero(t.volumen, 0)} kg</b><span>Volumen</span></div>
        <div><b className="num">{t.series}</b><span>Series</span></div>
        <div><b className="num">{t.reps}</b><span>Repeticiones</span></div>
      </div>

      {cambios && (
        <section className="tarjeta cambios-rutina" aria-labelledby="cambios-rutina">
          <h2 id="cambios-rutina" className="h2">¿Guardar en la rutina?</h2>
          <p>{textoCambios(cambios.anadidos, cambios.quitados, (id) => catalogo.porId.get(id)?.nombre ?? id)} en «{cambios.rutina.nombre}».</p>
          <div className="botones-fila">
            <button className="btn btn-primario" onClick={async () => {
              await resolverCambiosRutina(sesion.id, true);
              avisar({ texto: "Rutina actualizada." });
            }}>Guardar</button>
            <button className="btn btn-sec" onClick={() => resolverCambiosRutina(sesion.id, false)}>Dejarla igual</button>
          </div>
        </section>
      )}

      {!!recs?.length && (
        <section>
          <h2 className="h2">{recs.length === 1 ? "1 récord" : `${recs.length} récords`}</h2>
          <ul className="lista-records">
            {recs.map((r, i) => <li key={i}><span className="punto-rojo" aria-hidden="true" /><b>{r.ejercicio}</b><span className="num">{numero(r.kg)} kg × {r.reps}</span></li>)}
          </ul>
        </section>
      )}

      {musc.length > 0 && (
        <section>
          <h2 className="h2">Músculos trabajados</h2>
          <div className="musculos">
            <Cuerpo niveles={nivelesPorRegion(t.musculos, catalogo.taxonomia, 6)} ancho={96} etiqueta="Mapa muscular de la sesión" />
            <dl>
              {musc.slice(0, 6).map(([m, n]) => <dd key={m}><span className="crece">{catalogo.taxonomia.musculos[m]?.nombre}</span><span className="num sec">{numero(n, 1)} series</span></dd>)}
            </dl>
          </div>
        </section>
      )}

      <section>
        <h2 className="h2" id="val">¿Qué tal ha ido?</h2>
        <div className="estrellas" role="radiogroup" aria-labelledby="val">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} role="radio" aria-checked={sesion.valoracion === n} aria-label={`${n} de 5`}
              className={(sesion.valoracion ?? 0) >= n ? "on" : ""} onClick={() => editarSesion(sesion.id, { valoracion: n })}>
              <Icono n="estrella" tam={32} relleno={(sesion.valoracion ?? 0) >= n} />
            </button>
          ))}
        </div>
      </section>

      <div className="barra-fija">
        <button className="btn btn-primario btn-ancho" onClick={() => nav("/", { replace: true })}>Hecho</button>
      </div>
    </main>
  );
}

/** «Has añadido A y B y quitado C»: lo que cambió respecto a la rutina. */
function textoCambios(anadidos: string[], quitados: string[], nombre: (id: string) => string) {
  const lista = (ids: string[]) => {
    const ns = ids.map(nombre);
    return ns.length > 1 ? `${ns.slice(0, -1).join(", ")} y ${ns.at(-1)}` : ns[0] ?? "";
  };
  const partes = [anadidos.length ? `añadido ${lista(anadidos)}` : "", quitados.length ? `quitado ${lista(quitados)}` : ""].filter(Boolean);
  return `Has ${partes.join(" y ")}`;
}
