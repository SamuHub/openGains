import {
  agregar, type Agregado, musculosDeDeportes, claveDia, duracionLarga, finMes, finSemana, GRUPOS_RADAR, inicioMes, inicioSemana, numero, olvidados,
  ultimaVezPorMusculo, variacion,
} from "@opengains/core";
import { actividadesEntre } from "../cardio/datos";
import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { entradasEntre, resumenSesiones } from "../db/estadisticas";
import { useEstado } from "../estado";
import { Cuerpo, musculosDeRegion, nivelesPorRegion } from "../ui/Cuerpo";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";
import { Cambio } from "../ui/Cambio";
import { GraficaRadar } from "../ui/GraficaRadar";
import { TarjetaLigas } from "./ligas/Vitrina";
import { DesdeElPrimerDia } from "./PrimerDia";

type Periodo = "semana" | "mes" | "fechas";
const DIA = 864e5;

export function rango(p: Periodo, t: number, d?: number, h?: number): [number, number] {
  if (p === "semana") return [inicioSemana(t), finSemana(t)];
  if (p === "mes") return [inicioMes(t), finMes(t)];
  return [d ?? inicioSemana(t) - 27 * DIA, h ?? finSemana(t)];
}
const anterior = (p: Periodo, [a, b]: [number, number]): [number, number] =>
  p === "mes" ? [inicioMes(a - DIA), a] : [a - (b - a), a];

function textoRango(p: Periodo, [a, b]: [number, number]) {
  const f = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString("es-ES", o);
  if (p === "mes") { const s = f(a, { month: "long", year: "numeric" }); return s[0]!.toUpperCase() + s.slice(1); }
  const fin = b - 1;
  const mismoMes = new Date(a).getMonth() === new Date(fin).getMonth();
  return mismoMes ? `${f(a, { day: "numeric" })}–${f(fin, { day: "numeric", month: "long" })}` : `${f(a, { day: "numeric", month: "short" })} – ${f(fin, { day: "numeric", month: "short" })}`;
}

export function Estadisticas() {
  const { perfilId, catalogo, ajustes } = useEstado();
  const tax = catalogo.taxonomia;
  const nav = useNavigate();
  const [q, setParams] = useSearchParams();
  // Vive en Gym › Progreso: cada cambio conserva la pestaña (`?ver=`).
  const setQ = (o: Record<string, string>, op?: { replace?: boolean }) => setParams({ ...(q.get("ver") ? { ver: q.get("ver")! } : {}), ...o }, op);
  const periodo = (q.get("p") as Periodo) || "semana";
  const ancla = Number(q.get("t")) || Date.now();
  const [desde, hasta] = rango(periodo, ancla, Number(q.get("d")) || undefined, Number(q.get("h")) || undefined);
  /** Músculos de la hoja de detalle; con `titulo`, los de un grupo del radar. */
  const [detalle, setDetalle] = useState<{ musculos: string[]; titulo?: string } | null>(null);
  const [hojaFechas, setHojaFechas] = useState(false);
  /** Sentido del último cambio de periodo: con las flechas, el periodo nuevo entra por ese lado; si no, fundido. */
  const sentido = useRef(0);
  const op = { pesoCorporal: ajustes.pesoCorporal, pctPesoCorporal: ajustes.pctPesoCorporal };

  const datos = useLiveQuery(async () => {
    const [ant0, ant1] = anterior(periodo, [desde, hasta]);
    const [e, ea, historico, deportes] = await Promise.all([
      entradasEntre(perfilId, desde, hasta, catalogo),
      entradasEntre(perfilId, ant0, ant1, catalogo),
      entradasEntre(perfilId, Date.now() - 60 * DIA, Date.now() + DIA, catalogo),
      actividadesEntre(perfilId, Date.now() - 8 * DIA, Infinity),
    ]);
    // Lo que un deporte ha trabajado como principal estos días (la espalda tras escalar) no se da por olvidado.
    const porDeporte = musculosDeDeportes(deportes);
    const olv = olvidados(ultimaVezPorMusculo(historico), Date.now()).filter(([m]) => !porDeporte[m]?.principal);
    return { clave: `${periodo}:${desde}:${hasta}`, a: agregar(e, tax, op), ant: agregar(ea, tax, op), olv };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfilId, desde, hasta, periodo, catalogo, ajustes]);

  const mover = (dir: -1 | 1) => {
    const t = periodo === "mes" ? (dir < 0 ? desde - DIA : hasta + DIA) : ancla + dir * 7 * DIA;
    sentido.current = dir;
    setQ({ p: periodo, t: String(t) }, { replace: true });
  };
  const futuro = hasta > Date.now();
  const a = datos?.a;
  const objetivo = ajustes.objetivoSeries;

  return (
    <section className="estadisticas" aria-label="Progreso">
      <Segmentado etiqueta="Periodo" valor={periodo}
        opciones={[["semana", "Semana"], ["mes", "Mes"], ["fechas", "Fechas"]]}
        onElegir={(p) => { sentido.current = 0; if (p === "fechas") setHojaFechas(true); else setQ({ p }, { replace: true }); }} />
      <div className="rango">
        {periodo !== "fechas" ? <button className="icono-btn" onClick={() => mover(-1)} aria-label={periodo === "mes" ? "Mes anterior" : "Semana anterior"}><Icono n="izq" /></button> : <span />}
        <Cambio clave={`${periodo}:${desde}`} sentido={sentido.current} className="rango-texto"><b>{textoRango(periodo, [desde, hasta])}</b></Cambio>
        {periodo !== "fechas" ? <button className="icono-btn" onClick={() => mover(1)} disabled={futuro} aria-label={periodo === "mes" ? "Mes siguiente" : "Semana siguiente"}><Icono n="der" /></button> : <span />}
      </div>

      {a && datos && (
        <Cambio clave={datos.clave} sentido={sentido.current}>
          <div className="cifras">
            <Cifra titulo="Entrenos" valor={String(a.sesiones)} actual={a.sesiones} previo={datos.ant.sesiones} periodo={periodo} />
            <Cifra titulo="Volumen" valor={`${numero(a.volumen, 0)} kg`} actual={a.volumen} previo={datos.ant.volumen} periodo={periodo} />
            <Cifra titulo="Series" valor={String(a.series)} actual={a.series} previo={datos.ant.series} periodo={periodo} />
            <Cifra titulo="Repeticiones" valor={numero(a.reps, 0)} actual={a.reps} previo={datos.ant.reps} periodo={periodo} />
            {a.segundos > 0 && <Cifra titulo="Tiempo en ejercicios por tiempo" valor={duracionLarga(a.segundos)} actual={a.segundos} previo={datos.ant.segundos} periodo={periodo} ancha />}
          </div>

          {a.series === 0 ? (
            <p className="vacio-texto">No hay entrenos en este periodo.</p>
          ) : (
            <>
              <Mapa a={a} objetivo={objetivo} onMusculos={(musculos) => setDetalle({ musculos })} />
              <Equilibrio a={a} ant={datos.ant} periodo={periodo} onGrupo={(titulo, musculos) => setDetalle({ titulo, musculos })} />
              <SeriesEfectivas a={a} objetivo={objetivo} onMusculo={(m) => setDetalle({ musculos: [m] })} />
            </>
          )}
          {datos.olv.length > 0 && (
            <div className="olvido">
              <Icono n="reloj" className="tenue" />
              <div>
                <b>{datos.olv.slice(0, 3).map(([m]) => tax.musculos[m]?.nombre.split(" (")[0]).join(", ")}: {datos.olv[0]![1]} días o más sin trabajar</b>
                <span className="sec">Añade alguna serie en tu próximo entreno.</span>
              </div>
            </div>
          )}
        </Cambio>
      )}

      <TarjetaLigas />
      <DesdeElPrimerDia />
      <Constancia />

      <Hoja abierta={!!detalle} onCerrar={() => setDetalle(null)} titulo={detalle?.titulo ?? detalle?.musculos.map((m) => tax.musculos[m]?.nombre).join(" y ") ?? ""}>
        {detalle?.musculos.length === 0 && <p className="sec">Sin series en este periodo.</p>}
        {detalle && a && detalle.musculos.map((m) => {
          const d = a.detalle[m];
          return (
            <section key={m} className="det-musculo">
              {(detalle.musculos.length > 1 || detalle.titulo) && <h3>{tax.musculos[m]?.nombre}</h3>}
              {!d ? <p className="sec">Sin series en este periodo.</p> : (
                <>
                  <p className="num det-cifras">{numero(d.series, 1)} de {objetivo} series efectivas. {numero(d.volumen, 0)} kg</p>
                  <ul className="filas">
                    {Object.entries(d.ejercicios).sort((x, y) => y[1] - x[1]).map(([id, n]) => (
                      <li key={id}><Link className="fila-simple" to={`/ejercicios/${id}`}><span>{catalogo.porId.get(id)?.nombre}</span><span className="num sec">{numero(n, 1)}</span></Link></li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          );
        })}
      </Hoja>
      <HojaFechas abierta={hojaFechas} onCerrar={() => setHojaFechas(false)} desde={desde} hasta={hasta}
        onAplicar={(d, h) => { sentido.current = 0; setQ({ p: "fechas", d: String(d), h: String(h) }, { replace: true }); setHojaFechas(false); }} />
    </section>
  );
}

function Cifra({ titulo, valor, actual, previo, periodo, ancha }: { titulo: string; valor: string; actual: number; previo: number; periodo: Periodo; ancha?: boolean }) {
  const v = variacion(actual, previo);
  const frente = periodo === "semana" ? "la semana anterior" : periodo === "mes" ? "el mes anterior" : "el periodo anterior";
  return (
    <div className={`cifra ${ancha ? "cifra-ancha" : ""}`}>
      <span className="cifra-titulo">{titulo}</span>
      <b className="cifra-valor">{valor}</b>
      {v != null && Math.abs(v) >= 0.005 && (
        <span className="cifra-delta" title={`Frente a ${frente}`}>
          <Icono n={v > 0 ? "arriba" : "abajo"} tam={14} />{numero(Math.abs(v) * 100, 0)} % <span className="solo-lector">frente a {frente}</span>
        </span>
      )}
    </div>
  );
}

function Mapa({ a, objetivo, onMusculos }: { a: Agregado; objetivo: number; onMusculos: (m: string[]) => void }) {
  const { catalogo } = useEstado();
  const tax = catalogo.taxonomia;
  return (
    <section>
      <h2 className="h2">Músculos trabajados</h2>
      <Cuerpo niveles={nivelesPorRegion(a.musculos, tax, objetivo)} ancho={150}
        etiqueta="Mapa muscular del periodo. La lista de abajo tiene los mismos datos."
        onRegion={(r) => onMusculos(musculosDeRegion(r, tax))} />
      <div className="leyenda">
        <span className="rampa">Menos <i style={{ background: "var(--rampa-1)" }} /><i style={{ background: "var(--rampa-2)" }} /><i style={{ background: "var(--rampa-3)" }} /><i style={{ background: "var(--rampa-4)" }} /><i style={{ background: "var(--rampa-5)" }} /> Más</span>
      </div>
      <p className="sec nota-mapa">Toca un músculo para ver sus series y ejercicios. El tono más claro es {objetivo} series o más.</p>
    </section>
  );
}

function SeriesEfectivas({ a, objetivo, onMusculo }: { a: Agregado; objetivo: number; onMusculo: (m: string) => void }) {
  const { catalogo } = useEstado();
  const tax = catalogo.taxonomia;
  const lista = Object.entries(a.musculos).sort((x, y) => y[1] - x[1]);
  const sin = Object.keys(tax.musculos).filter((m) => !a.musculos[m] && m !== "manguito_rotador");
  return (
    <section>
      <h2 className="h2">Series efectivas</h2>
      <p className="sec">Objetivo: {objetivo} por músculo y semana. Principal cuenta 1 y secundario 0,5.</p>
      <ul className="lista-series">
        {lista.map(([m, n]) => (
          <li key={m}>
            <button onClick={() => onMusculo(m)}>
              <span className="ls-nombre">{tax.musculos[m]?.nombre}</span>
              <span className="num ls-n">{numero(n, 1)} <small>/ {objetivo}</small></span>
              <span className="barra" role="progressbar" aria-label={tax.musculos[m]?.nombre} aria-valuenow={n} aria-valuemin={0} aria-valuemax={objetivo}>
                <i className={n >= objetivo ? "lleno" : ""} style={{ transform: `scaleX(${Math.min(1, n / objetivo)})` }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {sin.length > 0 && <p className="sec sin-trabajar">Sin trabajar: {sin.map((m) => tax.musculos[m]?.nombre.split(" (")[0]).join(", ")}.</p>}
    </section>
  );
}

/** Radar de los seis grupos: series efectivas del periodo y, en discontinua, las del anterior. */
function Equilibrio({ a, ant, periodo, onGrupo }: { a: Agregado; ant: Agregado; periodo: Periodo; onGrupo: (titulo: string, musculos: string[]) => void }) {
  const ejes = GRUPOS_RADAR.map((g) => ({ id: g.id, nombre: g.nombre, valor: a.grupos[g.id] ?? 0, previo: ant.grupos[g.id] ?? 0 }));
  const hayAnterior = ant.series > 0;
  const nombreAnterior = periodo === "semana" ? "Semana anterior" : periodo === "mes" ? "Mes anterior" : "Periodo anterior";
  return (
    <section className="equilibrio">
      <h2 className="h2">Equilibrio</h2>
      <GraficaRadar ejes={hayAnterior ? ejes : ejes.map(({ previo: _, ...e }) => e)}
        etiqueta={`Series efectivas por grupo muscular${hayAnterior ? `, frente al ${nombreAnterior.toLowerCase()}` : ""}. Toca un grupo para ver sus músculos.`}
        onEje={(id) => {
          const g = GRUPOS_RADAR.find((x) => x.id === id)!;
          // Solo los músculos con series, de más a menos.
          onGrupo(g.nombre, g.musculos.filter((m) => a.detalle[m]).sort((x, y) => a.detalle[y]!.series - a.detalle[x]!.series));
        }} />
      <div className="leyenda">
        <span className="ley-item"><i className="radar-ley-actual" />Series efectivas</span>
        {hayAnterior && <span className="ley-item"><i className="radar-ley-previo" />{nombreAnterior}</span>}
      </div>
    </section>
  );
}

/** Mapa de constancia de las últimas 17 semanas, estilo GitHub. */
export function Constancia({ semanas = 17 }: { semanas?: number }) {
  const { perfilId, catalogo } = useEstado();
  const fin = finSemana(Date.now());
  const ini = fin - semanas * 7 * DIA;
  const ses = useLiveQuery(() => resumenSesiones(perfilId, catalogo, ini, fin), [perfilId, catalogo, ini, fin]);
  const [toque, setToque] = useState<string | null>(null);
  if (!ses) return null;
  const conEntreno = new Set(ses.map((s) => claveDia(s.fecha)));
  const hoy = claveDia(Date.now());
  const columnas = Array.from({ length: semanas }, (_, c) => Array.from({ length: 7 }, (_, f) => {
    const t = new Date(ini);
    t.setDate(t.getDate() + c * 7 + f);
    return t.getTime();
  }));
  const fmt = (t: number) => new Date(t).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
  const dias = conEntreno.size;
  return (
    <section>
      <h2 className="h2">Constancia</h2>
      <p className="sec">{dias === 1 ? "1 día" : `${dias} días`} con entreno en las últimas {semanas} semanas.</p>
      <div className="constancia" role="img" aria-label={`Mapa de constancia: ${dias} días con entreno en ${semanas} semanas`}>
        {columnas.map((col, c) => (
          <div key={c} className="c-col">
            {col.map((t) => {
              const k = claveDia(t), d = conEntreno.has(k);
              return <span key={k} className={`c-dia ${d ? "c-fuerza" : ""} ${k === hoy ? "c-hoy" : ""} ${t > Date.now() ? "c-futuro" : ""}`}
                onPointerDown={() => setToque(`${fmt(t)}: ${d ? "con entreno" : "sin entreno"}`)} />;
            })}
          </div>
        ))}
      </div>
      <div className="leyenda">
        <span className="ley-item"><i className="c-dia c-fuerza" />Con entreno</span>
        <span className="ley-item"><i className="c-dia" />Sin entreno</span>
      </div>
      {toque && <p className="sec toque" role="status">{toque[0]!.toUpperCase() + toque.slice(1)}</p>}
    </section>
  );
}

function HojaFechas({ abierta, onCerrar, desde, hasta, onAplicar }: {
  abierta: boolean; onCerrar: () => void; desde: number; hasta: number; onAplicar: (d: number, h: number) => void;
}) {
  const iso = (t: number) => claveDia(t);
  const [d, setD] = useState(iso(desde));
  const [h, setH] = useState(iso(hasta - 1));
  const atajo = (dias: number) => { const fin = new Date(); fin.setHours(0, 0, 0, 0); onAplicar(fin.getTime() - (dias - 1) * DIA, fin.getTime() + DIA); };
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Elegir fechas">
      <ul className="menu">
        {[[30, "Últimos 30 días"], [90, "Últimos 90 días"], [365, "Último año"]].map(([n, t]) => (
          <li key={n}><button onClick={() => atajo(n as number)}>{t}</button></li>
        ))}
      </ul>
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        const a = new Date(d + "T00:00").getTime(), b = new Date(h + "T00:00").getTime() + DIA;
        if (b > a) onAplicar(a, b);
      }}>
        <div className="dos-campos">
          <label className="campo"><span>Desde</span><input className="entrada" type="date" name="desde" autoComplete="off" value={d} onChange={(e) => setD(e.target.value)} required /></label>
          <label className="campo"><span>Hasta</span><input className="entrada" type="date" name="hasta" autoComplete="off" value={h} onChange={(e) => setH(e.target.value)} required /></label>
        </div>
        <button className="btn btn-primario btn-ancho" type="submit">Ver estas fechas</button>
      </form>
    </Hoja>
  );
}
