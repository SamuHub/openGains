import {
  type CeldaAnual, cuadriculaAnual, type DiaSalud, mediaPasos, numero, objetivoPasos, rachasPasos, semanaDe, sumarDias,
} from "@opengains/core";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useDiasSalud, usePasosPorHora } from "../servicios/iphone";
import { BarraCrece } from "../ui/BarraCrece";
import { ConPunto } from "../ui/Cabecera";
import { GraficaBarras } from "../ui/GraficaBarras";
import { Icono } from "../ui/Icono";

/** Semanas de la cuadrícula del año: dos mitades de 26 para que las casillas se vean en el móvil. */
const SEMANAS = 52;
const entero = (n: number) => numero(n, 0);
const plural = (n: number, uno: string, varios: string) => `${numero(n, 0)} ${n === 1 ? uno : varios}`;
const fecha = (dia: string, opciones: Intl.DateTimeFormatOptions) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", opciones).replace(".", "");
const DIAS = ["L", "M", "X", "J", "V", "S", "D"];

/**
 * Movimiento (sin reloj): los pasos de Salud del iPhone. Hoy frente al objetivo y por horas, la racha, la semana y el
 * año en una cuadrícula. Los totales salen de los resúmenes diarios de la API; las horas, de las muestras de hoy.
 */
export function Movimiento({ hoy }: { hoy: string }) {
  const desde = sumarDias(semanaDe(hoy)[0]!, -7 * (SEMANAS - 1));
  const dias = useDiasSalud(desde, hoy);
  const horas = usePasosPorHora(hoy);
  const objetivo = useMemo(() => (dias ? objetivoPasos(dias, hoy) : null), [dias, hoy]);
  // Sin datos (o sin conexión con la API, que deja la consulta sin resolver): cómo conseguirlos.
  if (!dias?.length) return (
    <p className="vacio-linea vacio-con-enlace"><Icono n="pasos" />
      <span>Sin pasos todavía. <Link to="/perfil?hoja=salud">Conectar Salud del iPhone</Link></span>
    </p>
  );
  return (
    <>
      <Hoy dias={dias} hoy={hoy} objetivo={objetivo} horas={horas} />
      <Semana dias={dias} hoy={hoy} objetivo={objetivo} />
      <Anio dias={dias} hoy={hoy} objetivo={objetivo} />
    </>
  );
}

function Hoy({ dias, hoy, objetivo, horas }: { dias: DiaSalud[]; hoy: string; objetivo: number | null; horas: number[] | undefined }) {
  const d = dias.find((x) => x.dia === hoy);
  const pasos = d?.pasos ?? 0;
  const racha = objetivo ? rachasPasos(dias, objetivo, hoy).actual : 0;
  const ahora = new Date().getHours();
  return (
    <section aria-labelledby="movimiento-hoy">
      <h2 className="h2" id="movimiento-hoy"><ConPunto texto="Hoy" /></h2>
      <div className="tarjeta pasos-tarjeta">
        <dl className={`cardio-cifras${d?.pisos == null ? " cardio-cifras-2" : ""}`}>
          <div><dt>Pasos</dt><dd className="num">{entero(pasos)}</dd></div>
          <div><dt>Distancia</dt><dd className="num">{numero((d?.metros ?? 0) / 1000)} <small>km</small></dd></div>
          {d?.pisos != null && <div><dt>Pisos</dt><dd className="num">{entero(d.pisos)}</dd></div>}
        </dl>
        {objetivo && (
          <div className="pasos-objetivo">
            <span className="mov-barra" role="progressbar" aria-label="Pasos de hoy frente al objetivo" aria-valuenow={pasos} aria-valuemax={objetivo}>
              <BarraCrece valor={pasos / objetivo} clave="movimiento-hoy" />
            </span>
            <p className="sec">
              {pasos >= objetivo ? <>Objetivo de {entero(objetivo)} cumplido</> : <>Faltan {entero(objetivo - pasos)} para {entero(objetivo)}</>}
            </p>
          </div>
        )}
        {horas && horas.some((h) => h > 0) && (
          <GraficaBarras etiqueta="Pasos por horas de hoy" fmtY={entero} alto={140}
            barras={horas.map((v, h) => ({ x: String(h), y: h > ahora ? null : v, ref: null }))}
            fmtX={(x) => (Number(x) % 6 === 0 ? `${x} h` : null)}
            detalle={(b) => `De ${b.x}:00 a ${Number(b.x) + 1}:00`} />
        )}
      </div>
      {racha > 0 && <p className="cardio-racha sec"><Icono n="llama" />Racha de {plural(racha, "día", "días")} con el objetivo</p>}
    </section>
  );
}

/** La semana de lunes a domingo con el objetivo como referencia, en rojo los días que llegan. */
function Semana({ dias, hoy, objetivo }: { dias: DiaSalud[]; hoy: string; objetivo: number | null }) {
  const semana = semanaDe(hoy);
  const media = mediaPasos(dias, semana[0]!, hoy);
  const metros = dias.filter((d) => d.dia >= semana[0]! && d.dia <= hoy).reduce((s, d) => s + d.metros, 0);
  return (
    <section className="tarjeta modulo-progreso" aria-labelledby="movimiento-semana">
      <h2 className="h2" id="movimiento-semana">Esta semana</h2>
      <dl className="cardio-cifras cardio-cifras-2">
        <div><dt>Media diaria</dt><dd className="num">{media === null ? "–" : entero(media)}</dd></div>
        <div><dt>Distancia</dt><dd className="num">{numero(metros / 1000)} <small>km</small></dd></div>
      </dl>
      <GraficaBarras etiqueta="Pasos por día de la semana" fmtY={entero} alto={170}
        barras={semana.map((dia) => {
          const p = dia > hoy ? null : dias.find((x) => x.dia === dia)?.pasos ?? null;
          return { x: dia, y: p, ref: objetivo, clase: objetivo && p !== null && p >= objetivo ? "cardio" : undefined };
        })}
        fmtX={(_, i) => DIAS[i]!}
        detalle={(b) => fecha(b.x, { weekday: "long", day: "numeric", month: "long" })} />
    </section>
  );
}

/** El año en dos mitades de 26 semanas; tocar una casilla dice su día y sus pasos. */
function Anio({ dias, hoy, objetivo }: { dias: DiaSalud[]; hoy: string; objetivo: number | null }) {
  const celdas = useMemo(() => cuadriculaAnual(dias, objetivo, hoy, SEMANAS), [dias, objetivo, hoy]);
  const [activa, setActiva] = useState<CeldaAnual | null>(null);
  const desde = celdas[0]![0]!.dia;
  const conDatos = dias.filter((d) => d.dia >= desde);
  const media = mediaPasos(dias, desde, hoy);
  const cumplidos = objetivo ? conDatos.filter((d) => d.pasos >= objetivo).length : 0;
  const mejor = objetivo ? rachasPasos(conDatos, objetivo, hoy).mejor : 0;
  const mitad = SEMANAS / 2;
  return (
    <section className="tarjeta modulo-progreso" aria-labelledby="movimiento-anio">
      <h2 className="h2" id="movimiento-anio">El año</h2>
      <dl className={`cardio-cifras${objetivo ? "" : " cardio-cifras-2"}`}>
        <div><dt>Media diaria</dt><dd className="num">{media === null ? "–" : entero(media)}</dd></div>
        {objetivo && <div><dt>Con objetivo</dt><dd className="num">{entero(cumplidos)} <small>días</small></dd></div>}
        <div><dt>Mejor racha</dt><dd className="num">{entero(mejor)} <small>días</small></dd></div>
      </dl>
      <div className="anual" role="img"
        aria-label={`Pasos del año: ${plural(conDatos.length, "día", "días")} con datos${objetivo ? `, ${cumplidos} con el objetivo de ${entero(objetivo)}` : ""}`}>
        <Mitad semanas={celdas.slice(0, mitad)} onElegir={setActiva} />
        <Mitad semanas={celdas.slice(mitad)} onElegir={setActiva} />
      </div>
      <div className="anual-pie">
        <p className="sec" role="status">
          {activa && <>{fecha(activa.dia, { weekday: "short", day: "numeric", month: "short" })}: <b className="num">{activa.pasos === null ? "sin datos" : plural(activa.pasos, "paso", "pasos")}</b></>}
        </p>
        <span className="anual-leyenda sec" aria-hidden="true">
          Menos {[1, 2, 3].map((n) => <i key={n} data-nivel={n} />)} Más{objetivo && <> <i data-nivel={4} /> Objetivo</>}
        </span>
      </div>
    </section>
  );
}

/** 26 semanas en columnas de lunes a domingo, con el mes encima de la semana en que empieza. */
function Mitad({ semanas, onElegir }: { semanas: CeldaAnual[][]; onElegir: (c: CeldaAnual | null) => void }) {
  const rejilla = useRef<HTMLDivElement>(null);
  const elegir = (x: number, y: number) => {
    const r = rejilla.current!.getBoundingClientRect();
    const col = Math.floor(((x - r.left) / r.width) * semanas.length), fila = Math.floor(((y - r.top) / r.height) * 7);
    const c = semanas[col]?.[fila];
    onElegir(c && !c.futuro ? c : null);
  };
  return (
    <div className="anual-mitad">
      <div className="anual-meses" aria-hidden="true">
        {semanas.map((s, i) => {
          const primero = s.find((c) => c.dia.endsWith("-01"));
          return primero ? <span key={primero.dia} style={{ gridColumn: `${i + 1} / span 4` }}>{fecha(primero.dia, { month: "short" })}</span> : null;
        })}
      </div>
      <div className="anual-rejilla" ref={rejilla} style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => elegir(e.clientX, e.clientY)} onPointerMove={(e) => e.buttons && elegir(e.clientX, e.clientY)}>
        {semanas.flat().map((c) => <i key={c.dia} data-nivel={c.futuro ? undefined : c.nivel} />)}
      </div>
    </div>
  );
}
