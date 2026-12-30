import {
  alturaEquivalente, claveResumen, type Deporte, disponible, duracionLarga, esDeporte, maratones, NOMBRE_DIA_SEMANA, nombreDeporte, numero,
  periodoDe, type PeriodoResumen, pesoEquivalente, type Resumen, tituloResumen,
} from "@opengains/core";
import { animate, AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useParams } from "react-router";
import { IlustracionDeporte } from "../cardio/Ilustracion";
import { useEstado } from "../estado";
import { ConPunto, useEnUnaLinea } from "../ui/Cabecera";
import { Icono } from "../ui/Icono";
import { Marca } from "../ui/Logo";
import { curva } from "../ui/movimiento";
import { useVolver } from "../ui/volver";
import { ahora, marcarVisto, useResumen } from "./datos";

/**
 * Resumen al estilo Wrapped: pantallas a pantalla completa que avanzan solas (cada barra de arriba es una) y
 * se pasan tocando: a la izquierda, atrás; en el resto, adelante. Mantener pulsado para. Con movimiento reducido no
 * avanzan solas ni cuentan las cifras. Acaba siempre con la frase.
 */
export function Repaso() {
  const { tipo, inicio = "" } = useParams();
  const valido = (tipo === "semana" || tipo === "mes" || tipo === "año") && /^\d{4}-\d{2}-\d{2}$/.test(inicio);
  const p = valido ? periodoDe(tipo, inicio) : null;
  const { dia, hora } = ahora();
  if (!p || p.inicio !== inicio || !disponible(p, dia, hora)) return <Navigate to="/" replace />;
  return <Cargar key={claveResumen(p)} p={p} />;
}

function Cargar({ p }: { p: PeriodoResumen }) {
  const r = useResumen(p);
  const cerrar = useVolver("/");
  const clave = claveResumen(p);
  useEffect(() => { void marcarVisto(p); }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className="repaso" data-fondo={r ? undefined : "negro"}>
      {r ? <Historia r={r} onCerrar={cerrar} /> : (
        <div className="repaso-cargando" aria-busy="true"><span className="solo-lector">Preparando tu Wrapped…</span></div>
      )}
    </main>
  );
}

type Fondo = "negro" | "claro" | "rojo";
interface Diapositiva { id: string; fondo: Fondo; contenido: ReactNode }

const EN_EL: Record<PeriodoResumen["tipo"], { pasado: string; de: string; este: string; siguiente: string }> = {
  semana: { pasado: "la semana pasada", de: "de la semana", este: "esta semana", siguiente: "la semana que viene" },
  mes: { pasado: "el mes pasado", de: "del mes", este: "este mes", siguiente: "el mes que viene" },
  año: { pasado: "el año pasado", de: "del año", este: "este año", siguiente: "el año que viene" },
};
const plural = (n: number, una: string, varias: string) => `${numero(n, 0)} ${n === 1 ? una : varias}`;

function Historia({ r, onCerrar }: { r: Resumen; onCerrar: () => void }) {
  const { catalogo } = useEstado();
  const reducir = useReducedMotion();
  const [indice, setIndice] = useState(0);
  const [pausa, setPausa] = useState(false);
  const mantenido = useRef(false);
  const temporizador = useRef<number>(0);
  const [vez, setVez] = useState(0);
  const diapositivas = useMemo(() => construir(r, {
    ejercicio: (id) => catalogo.porId.get(id)?.nombre ?? "",
    musculo: (id) => catalogo.taxonomia.musculos[id]?.nombre ?? "",
  }, () => { setIndice(0); setVez((v) => v + 1); }, onCerrar), [r, catalogo, onCerrar]);
  const ultima = diapositivas.length - 1;
  const actual = diapositivas[Math.min(indice, ultima)]!;
  const ir = (d: number) => setIndice((i) => Math.max(0, Math.min(ultima, i + d)));

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1);
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  const empezarPulsacion = () => {
    mantenido.current = false;
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => { mantenido.current = true; setPausa(true); }, 250);
  };
  const soltar = () => { window.clearTimeout(temporizador.current); setPausa(false); };
  const tocar = (d: number) => {
    if (mantenido.current) { mantenido.current = false; return; }
    ir(d);
  };

  return (
    <div className={`repaso-historia${pausa ? " en-pausa" : ""}`} data-fondo={actual.fondo}
      onPointerDown={empezarPulsacion} onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar}>
      <div className="repaso-barras" aria-hidden="true">
        {diapositivas.map((d, i) => (
          <span key={`${vez}-${d.id}`} className={i < indice ? "hecha" : i === indice ? "activa" : undefined}>
            {i === indice && i < ultima && !reducir && (
              <i key={`${vez}-${indice}`} onAnimationEnd={() => ir(1)} />
            )}
          </span>
        ))}
      </div>
      <button className="icono-btn repaso-cerrar" aria-label="Cerrar" onClick={onCerrar} onPointerDown={(e) => e.stopPropagation()}><Icono n="x" /></button>
      <button className="repaso-zona repaso-atras" aria-label="Anterior" onClick={() => tocar(-1)} disabled={indice === 0} />
      <button className="repaso-zona repaso-adelante" aria-label="Siguiente" onClick={() => tocar(1)} disabled={indice === ultima} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.section key={`${vez}-${actual.id}`} className={`repaso-diapositiva diapositiva-${actual.id}`} aria-live="polite"
          initial="oculto" animate="visible" exit={{ opacity: 0, transition: { duration: 0.12 } }}
          variants={{ visible: { transition: { staggerChildren: 0.12, delayChildren: 0.08 } } }}>
          {actual.contenido}
        </motion.section>
      </AnimatePresence>
      <span className="solo-lector" aria-live="polite">{`${indice + 1} de ${diapositivas.length}`}</span>
    </div>
  );
}

const aparece: Variants = {
  oculto: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: curva.salida } },
};
const sube: Variants = {
  oculto: { y: "105%" },
  visible: { y: 0, transition: { duration: 0.7, ease: curva.salida } },
};

/** Un bloque que entra con la diapositiva, uno detrás de otro. */
const A = ({ children, className, as = "p" }: { children: ReactNode; className?: string; as?: "p" | "div" | "h1" | "h2" | "ul" | "blockquote" }) => {
  const M = motion[as];
  return <M className={className} variants={aparece}>{children}</M>;
};

/** Cifra que cuenta desde cero al aparecer; con movimiento reducido, ya hecha. */
function Contador({ valor, decimales = 0, retraso = 0.25 }: { valor: number; decimales?: number; retraso?: number }) {
  const reducir = useReducedMotion();
  const [v, setV] = useState(reducir ? valor : 0);
  useEffect(() => {
    if (reducir) { setV(valor); return; }
    const c = animate(0, valor, { duration: 1.2, delay: retraso, ease: curva.salida, onUpdate: setV });
    return () => c.stop();
  }, [valor, reducir, retraso]);
  return <span className="num">{numero(v, decimales)}</span>;
}

interface Nombres { ejercicio: (id: string) => string; musculo: (id: string) => string }

function construir(r: Resumen, nombres: Nombres, repetir: () => void, cerrar: () => void): Diapositiva[] {
  const t = EN_EL[r.periodo.tipo];
  const { titulo, fechas } = tituloResumen(r.periodo);
  const medio: Omit<Diapositiva, "fondo">[] = [];

  medio.push({ id: "dias", contenido: <Dias r={r} /> });

  const g = r.gym;
  if (g) {
    const dif = g.entrenos - g.antes;
    medio.push({
      id: "gym", contenido: <>
        <A className="repaso-etiqueta">Gym</A>
        <A className="repaso-cifra"><Contador valor={g.entrenos} /></A>
        <A className="repaso-unidad">{g.entrenos === 1 ? "entreno" : "entrenos"}</A>
        <A className="repaso-texto">{dif === 0 ? `Los mismos que ${t.pasado}.` : `${plural(Math.abs(dif), dif > 0 ? "más" : "menos", dif > 0 ? "más" : "menos")} que ${t.pasado}.`}</A>
        <A as="ul" className="repaso-datos">
          <li><b className="num">{duracionLarga(g.segundos)}</b><span>entrenando</span></li>
          <li><b className="num">{numero(g.series, 0)}</b><span>series</span></li>
          <li><b className="num">{numero(g.reps, 0)}</b><span>repeticiones</span></li>
        </A>
        {g.franja && g.diaFavorito !== null && <A className="repaso-texto">Sobre todo por la {g.franja === "mediodía" ? "hora de comer" : g.franja} y los {NOMBRE_DIA_SEMANA[g.diaFavorito]}{g.diaFavorito >= 5 ? "s" : ""}.</A>}
      </>,
    });
    if (g.volumen > 0) {
      const eq = pesoEquivalente(g.volumen);
      const toneladas = g.volumen >= 1000;
      medio.push({
        id: "volumen", contenido: <>
          <A className="repaso-etiqueta">Has levantado</A>
          <A className="repaso-cifra">{toneladas ? <Contador valor={g.volumen / 1000} decimales={1} /> : <Contador valor={g.volumen} />}</A>
          <A className="repaso-unidad">{toneladas ? "toneladas" : "kilos"}</A>
          {eq && <>
            <A className="repaso-texto">Como levantar</A>
            <A className="repaso-equivalencia"><ConPunto texto={`${eq.n === 1 ? "un" : numero(eq.n, 0)} ${eq.cosa}`} /></A>
            <Fichas n={eq.n} />
          </>}
        </>,
      });
    }
    if (g.records.length || g.estrella) {
      medio.push({
        id: "records", contenido: <>
          <A className="repaso-etiqueta">{g.records.length ? plural(g.records.length, "récord", "récords") : `Tu ejercicio ${t.de}`}</A>
          {g.records.length > 0 && (
            <A as="ul" className="repaso-records">
              {g.records.slice(0, 3).map((x) => (
                <motion.li key={x.ejercicioId} variants={aparece}>
                  <Icono n="medalla" />
                  <span><b>{nombres.ejercicio(x.ejercicioId)}</b><span className="num">{numero(x.kg, 2)} kg × {x.reps}</span></span>
                  <span className="repaso-mejora num">+{numero(x.e1rm - x.antes, 1)} kg</span>
                </motion.li>
              ))}
            </A>
          )}
          {g.records.length > 0 && <A className="repaso-nota">Subida del 1RM estimado</A>}
          {g.estrella && <>
            {g.records.length > 0 && <A className="repaso-etiqueta repaso-separada">Tu ejercicio {t.de}</A>}
            <A className="repaso-destacado"><ConPunto texto={nombres.ejercicio(g.estrella.ejercicioId)} /></A>
            <A className="repaso-texto">{plural(g.estrella.series, "serie", "series")}{g.musculo ? `. Lo que más has trabajado: ${nombres.musculo(g.musculo).toLowerCase()}.` : "."}</A>
          </>}
        </>,
      });
    }
  }

  const a = r.actividad;
  if (a) {
    const km = a.metros / 1000;
    const dif = (a.metros - a.metrosAntes) / 1000;
    const top = a.deportes[0]!;
    const alto = alturaEquivalente(a.desnivel);
    const mar = maratones(a.metros);
    medio.push({
      id: "actividad", contenido: <>
        <A className="repaso-etiqueta">Actividad</A>
        {km >= 0.1 ? <>
          <A className="repaso-cifra"><Contador valor={km} decimales={1} /></A>
          <A className="repaso-unidad">kilómetros</A>
          {a.metrosAntes > 0 && Math.abs(dif) >= 0.1 && <A className="repaso-texto">{numero(Math.abs(dif), 1)} km {dif > 0 ? "más" : "menos"} que {t.pasado}.</A>}
        </> : <>
          <A className="repaso-cifra"><Contador valor={a.veces} /></A>
          <A className="repaso-unidad">{a.veces === 1 ? "actividad" : "actividades"}</A>
        </>}
        <A as="ul" className="repaso-datos">
          <li><b className="num">{duracionLarga(a.segundos)}</b><span>en movimiento</span></li>
          {km >= 0.1 && <li><b className="num">{numero(a.veces, 0)}</b><span>{a.veces === 1 ? "actividad" : "actividades"}</span></li>}
          {a.desnivel >= 1 && <li><b className="num">{numero(a.desnivel, 0)} m</b><span>de desnivel</span></li>}
        </A>
        {mar && <A className="repaso-texto">{numero(mar, 1)} {mar === 1 ? "maratón" : "maratones"} en total.</A>}
        {alto && <A className="repaso-texto">Has subido {alto.veces === 1 ? "" : `${numero(alto.veces, 1)} veces `}{alto.sitio}.</A>}
      </>,
    });
    if (esDeporte(top.deporte)) {
      const larga = a.masLarga;
      medio.push({
        id: "deporte", contenido: <>
          <A className="repaso-etiqueta">Lo que más has hecho</A>
          <A as="div" className="repaso-il"><IlustracionDeporte deporte={top.deporte as Deporte} /></A>
          <A className="repaso-destacado"><ConPunto texto={nombreDeporte(top.deporte as Deporte)} /></A>
          <A className="repaso-texto">{plural(top.veces, "vez", "veces")}, {duracionLarga(top.segundos)}.</A>
          {larga && larga.metros >= 100 && esDeporte(larga.deporte) && (
            <A className="repaso-texto">La más larga: {numero(larga.metros / 1000, 1)} km de {nombreDeporte(larga.deporte as Deporte).toLowerCase()}.</A>
          )}
        </>,
      });
    }
  }

  const c = r.comida;
  if (c) {
    medio.push({
      id: "comida", contenido: <>
        <A className="repaso-etiqueta">Comida</A>
        <A as="div" className="repaso-anillo-caja"><Anillo valor={c.conObjetivo ? c.dentro / c.conObjetivo : c.dias / c.total}>
          <b className="num"><Contador valor={c.conObjetivo ? c.dentro : c.dias} /></b>
          <span>{c.conObjetivo ? `de ${c.conObjetivo} días en tu objetivo` : `de ${c.total} días`}</span>
        </Anillo></A>
        <A as="ul" className="repaso-datos">
          <li><b className="num">{numero(c.dias, 0)}/{numero(c.total, 0)}</b><span>días registrados</span></li>
          <li><b className="num">{numero(c.mediaKcal, 0)}</b><span>kcal de media</span></li>
          <li><b className="num">{numero(c.mediaProteina, 0)} g</b><span>de proteína al día</span></li>
        </A>
        {c.racha >= 3 && <A className="repaso-texto">Tu mejor racha: {plural(c.racha, "día", "días")} seguidos apuntando.</A>}
      </>,
    });
  }

  if (r.peso) {
    const cambio = r.peso.cambio;
    medio.push({
      id: "peso", contenido: <>
        <A className="repaso-etiqueta">Tu peso</A>
        <A className="repaso-cifra">{Math.abs(cambio) < 0.05 ? "=" : cambio > 0 ? "+" : "−"}<Contador valor={Math.abs(cambio)} decimales={1} /></A>
        <A className="repaso-unidad">kilos {t.este}</A>
        <A className="repaso-texto">Última pesada: <span className="num">{numero(r.peso.ultimo, 1)}</span> kg.</A>
      </>,
    });
  }

  const ciclo: Fondo[] = ["claro", "rojo", "negro"];
  return [
    {
      id: "portada", fondo: "negro", contenido: <Portada titulo={titulo} fechas={fechas} />,
    },
    ...medio.map((d, i) => ({ ...d, fondo: ciclo[i % ciclo.length]! })),
    {
      id: "frase", fondo: "negro", contenido: <>
        <A className="repaso-etiqueta">Para {t.siguiente}</A>
        <A as="blockquote" className="repaso-frase"><p>«{r.frase.texto}»</p>{r.frase.autor && <footer>{r.frase.autor}</footer>}</A>
        <A as="div" className="repaso-acciones">
          <button className="btn repaso-btn-secundario" onClick={repetir} onPointerDown={(e) => e.stopPropagation()}><Icono n="repetir" />Otra vez</button>
          <button className="btn repaso-btn" onClick={cerrar} onPointerDown={(e) => e.stopPropagation()}>Cerrar</button>
        </A>
      </>,
    },
  ];
}

/** Título en una palabra por línea, del tamaño con el que cabe la más larga («SEPTIEMBRE.»), que sube desde su máscara. */
function Portada({ titulo, fechas }: { titulo: string; fechas: string }) {
  const palabras = titulo.split(" ");
  const larga = palabras.reduce((m, x, i) => (x.length + (i === palabras.length - 1 ? 1 : 0) >= palabras[m]!.length ? i : m), 0);
  const [ref, ajuste] = useEnUnaLinea<HTMLSpanElement>(titulo, 96, 40);
  return <>
    <A as="div" className="repaso-marca"><Marca /></A>
    <h1 className="repaso-titulo" style={{ fontSize: ajuste.tam }}>
      {palabras.map((palabra, i) => (
        <span key={i} className="repaso-mascara">{i > 0 && " "}
          <motion.span ref={i === larga ? ref : undefined} variants={sube}>{i === palabras.length - 1 ? <ConPunto texto={palabra} /> : palabra}</motion.span>
        </span>
      ))}
    </h1>
    <A className="repaso-fechas">{fechas}</A>
  </>;
}

/** Días con gym o actividad: puntos de la semana, calendario del mes o mapa del año. */
function Dias({ r }: { r: Resumen }) {
  const tipo = r.periodo.tipo;
  const vacio = r.activos === 0;
  const desfase = (new Date(`${r.periodo.inicio}T00:00:00Z`).getUTCDay() + 6) % 7;
  const celdas = [...Array.from({ length: tipo === "semana" ? 0 : desfase }, () => null), ...r.dias];
  const clase = (d: (typeof r.dias)[number]) => (d.gym && d.actividad ? "ambos" : d.gym ? "gym" : d.actividad ? "actividad" : "");
  const LETRAS = ["L", "M", "X", "J", "V", "S", "D"];
  return <>
    <A className="repaso-etiqueta">{vacio ? "Descanso" : "Días en movimiento"}</A>
    {vacio ? (
      <A className="repaso-destacado"><ConPunto texto="Tocaba descansar" /></A>
    ) : <>
      <A className="repaso-cifra"><Contador valor={r.activos} /></A>
      <A className="repaso-unidad">de {plural(r.dias.length, "día", "días")}</A>
    </>}
    <motion.div className={`repaso-dias repaso-dias-${tipo}`} role="img" variants={{ visible: { transition: { staggerChildren: tipo === "año" ? 0.002 : tipo === "mes" ? 0.02 : 0.06, delayChildren: 0.3 } } }}
      aria-label={`${plural(r.dias.filter((d) => d.gym).length, "día", "días")} de gym y ${plural(r.dias.filter((d) => d.actividad).length, "día", "días")} de actividad.`}>
      {celdas.map((d, i) => (
        <motion.span key={d?.dia ?? `v${i}`} className={d ? clase(d) : "vacia"}
          variants={{ oculto: { scale: 0.4, opacity: 0 }, visible: { scale: 1, opacity: 1, transition: { duration: 0.35, ease: curva.salida } } }}>
          {tipo === "semana" && <small>{LETRAS[i]}</small>}
        </motion.span>
      ))}
    </motion.div>
    <A as="ul" className="repaso-leyenda">
      <li><span className="gym" />Gym</li>
      <li><span className="actividad" />Actividad</li>
    </A>
  </>;
}

/** Fichas que caen una detrás de otra (como mucho 12): una por cada coche, elefante o piano. */
function Fichas({ n }: { n: number }) {
  return (
    <motion.div className="repaso-fichas" aria-hidden="true" variants={{ visible: { transition: { staggerChildren: 0.08, delayChildren: 0.5 } } }}>
      {Array.from({ length: Math.min(n, 12) }, (_, i) => (
        <motion.span key={i} variants={{ oculto: { y: -40, opacity: 0 }, visible: { y: 0, opacity: 1, transition: { type: "spring", duration: 0.5, bounce: 0.35 } } }} />
      ))}
    </motion.div>
  );
}

function Anillo({ valor, children }: { valor: number; children: ReactNode }) {
  const reducir = useReducedMotion();
  const R = 70, L = 2 * Math.PI * R;
  return (
    <div className="repaso-anillo">
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r={R} className="fondo" />
        <motion.circle cx="80" cy="80" r={R} className="valor" strokeDasharray={L}
          initial={{ strokeDashoffset: reducir ? L * (1 - valor) : L }} animate={{ strokeDashoffset: L * (1 - Math.min(1, valor)) }}
          transition={{ duration: 1.2, delay: 0.35, ease: curva.salida }} />
      </svg>
      <div className="repaso-anillo-centro">{children}</div>
    </div>
  );
}
