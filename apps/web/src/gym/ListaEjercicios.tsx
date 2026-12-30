import type { Ejercicio } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { startTransition, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { rango, repetida } from "./catalogo/catalogo";
import { useUrlMedia } from "./catalogo/media";
import { useMini } from "./tresd/datos";
import { db } from "../db/db";
import { useEstado } from "../estado";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { transicion } from "../ui/movimiento";

/**
 * Miniaturas ya cargadas, las últimas que se han visto. Al volver a una lista sus filas se montan de cero y, con carga
 * diferida, WebKit deja el hueco vacío unos fotogramas aunque la imagen esté guardada. Conservarlas aquí las mantiene en
 * la memoria del navegador, y las que ya están se pintan a la vez que la fila.
 */
const vistas = new Map<string, HTMLImageElement>();
const MAX_VISTAS = 400;

function recordarVista(src: string) {
  if (src.startsWith("blob:")) return; // las fotos propias cambian de URL en cada montaje
  const img = vistas.get(src) ?? Object.assign(new Image(), { src });
  vistas.delete(src);
  vistas.set(src, img);
  if (vistas.size > MAX_VISTAS) vistas.delete(vistas.keys().next().value!);
}

function ImagenMini({ src, tam, onFallo }: { src: string; tam: number; onFallo: () => void }) {
  const vista = vistas.has(src);
  // `loading` y `decoding` van antes que `src`: al ponerla, el navegador ya decide cómo cargarla.
  return <img loading={vista ? "eager" : "lazy"} decoding={vista ? "sync" : "async"} src={src} alt="" width={tam} height={tam}
    onLoad={() => recordarVista(src)} onError={onFallo} />;
}

export function Miniatura({ e, tam = 48 }: { e: Ejercicio; tam?: number }) {
  const [fallo, setFallo] = useState(false);
  const propia = useUrlMedia(e.media?.imagen);
  const mini = useMini(e.id);
  if (mini && !fallo) {
    return (
      <span className="mini mini-tresd" style={{ width: tam, height: tam }} aria-hidden="true">
        <ImagenMini src={mini} tam={tam} onFallo={() => setFallo(true)} />
      </span>
    );
  }
  const url = propia;
  if (!e.media || fallo || !url) return <span className="mini mini-vacia" style={{ width: tam, height: tam }} aria-hidden="true" />;
  return (
    <span className={`mini mini-${e.media.fondo}`} style={{ width: tam, height: tam }} aria-hidden="true">
      {e.media.video
        ? <video src={url} muted playsInline preload="metadata" width={tam} height={tam} />
        : <ImagenMini src={url} tam={tam} onFallo={() => setFallo(true)} />}
    </span>
  );
}

/** Orden alfabético sin distinguir tildes ni mayúsculas (como `plegar`), sin normalizar en cada comparación. */
const orden = new Intl.Collator("es", { sensitivity: "base" });

/** Filas que hacían falta para llegar a donde se bajó, por lista: al volver de una ficha se pintan de una vez. */
const filasVistas = new Map<string, number>();
const ALTO_FILA = 68;

/**
 * Cuántas filas de una lista larga pintar: primero las que caben en la pantalla y el resto por tandas,
 * cada una en una transición, para que abrir la lista (1.500 ejercicios) no congele la pantalla.
 * Vuelve a empezar cuando cambia `clave` (otra búsqueda u otros filtros). Con `recordar`, empieza con las
 * filas que hacían falta la última vez, para que el scroll se pueda restaurar al volver.
 */
function useFilasPorTandas(total: number, clave: string, recordar: boolean, primera = 40, tanda = 150) {
  const inicial = (k: string) => Math.max(primera, recordar ? filasVistas.get(k) ?? 0 : 0);
  const [estado, setEstado] = useState(() => ({ clave, n: inicial(clave) }));
  const n = estado.clave === clave ? estado.n : inicial(clave);
  if (estado.clave !== clave) setEstado({ clave, n });
  useEffect(() => {
    if (n >= total) return;
    const t = setTimeout(() => startTransition(() => setEstado((e) => (e.clave === clave ? { clave, n: e.n + tanda } : e))), 16);
    return () => clearTimeout(t);
  }, [n, total, clave, tanda]);
  useEffect(() => {
    if (!recordar) return;
    // La ventana es la que hace scroll; la altura de fila es la mínima, así que sobra alguna.
    const anotar = () => { if (window.scrollY > 0) filasVistas.set(clave, Math.ceil((window.scrollY + window.innerHeight) / ALTO_FILA) + 10); };
    window.addEventListener("scroll", anotar, { passive: true });
    return () => window.removeEventListener("scroll", anotar);
  }, [recordar, clave]);
  return Math.min(n, total);
}

/** ¿Se puede hacer con el material disponible? El peso corporal siempre cuenta. */
export const disponible = (e: Ejercicio, materiales: string[] | null) =>
  !materiales || e.material.split(", ").every((m) => m === "Peso corporal" || materiales.includes(m));

export function ListaEjercicios({ onAbrir, onElegir, sugeridos, tituloSugeridos = "Variantes", multi = true, enUrl = false, soloSi }: {
  onAbrir?: (e: Ejercicio) => void;
  onElegir?: (ids: string[]) => void;
  sugeridos?: string[];
  tituloSugeridos?: string;
  multi?: boolean;
  /** Guarda búsqueda y filtros en la URL (al volver de una ficha siguen ahí). */
  enUrl?: boolean;
  /** Deja solo los que lo cumplen (con `useCallback`: rehace la lista al cambiar). */
  soloSi?: (e: Ejercicio) => boolean;
}) {
  const { catalogo, perfilId, ajustes } = useEstado();
  const reducir = useReducedMotion();
  const { taxonomia: tax } = catalogo;
  const [params, setParams] = useSearchParams();
  const ini = (k: string) => (enUrl ? params.get(k) : null);
  const [texto, setTexto] = useState(ini("q") ?? "");
  const q = useDeferredValue(texto);
  const [musculo, setMusculo] = useState<string | null>(ini("musculo"));
  const [material, setMaterial] = useState<string | null>(ini("material"));
  const [miGimnasio, setMiGimnasio] = useState(!!ajustes.materiales && ini("todo") == null);
  useEffect(() => {
    if (!enUrl) return;
    const p = new URLSearchParams();
    const ver = params.get("ver");
    if (ver) p.set("ver", ver); // la pestaña de Gym en la que está la lista
    if (q.trim()) p.set("q", q.trim());
    if (musculo) p.set("musculo", musculo);
    if (material) p.set("material", material);
    if (ajustes.materiales && !miGimnasio) p.set("todo", "1");
    setParams(p, { replace: true, preventScrollReset: true });
  }, [enUrl, q, musculo, material, miGimnasio, ajustes.materiales, setParams]);
  const [hoja, setHoja] = useState<"musculo" | "material" | null>(null);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const eligiendo = !!onElegir;

  const favoritos = useLiveQuery(async () =>
    (await db.prefs.where("perfilId").equals(perfilId).toArray()).filter((p) => p.favorito).map((p) => p.ejercicioId), [perfilId]) ?? [];
  const recientes = useLiveQuery(async () => {
    const bs = (await db.bloques.where("perfilId").equals(perfilId).toArray()).filter((b) => !b.borrado);
    bs.sort((a, b) => b.fecha - a.fecha);
    return [...new Set(bs.map((b) => b.ejercicioId))].slice(0, 8);
  }, [perfilId]) ?? [];

  // Las fichas repetidas solo salen si ya se usan: con entrenos, en una rutina o de favoritas.
  const usadas = useLiveQuery(async () => {
    const [bloques, rutinas, prefs] = await Promise.all([
      db.bloques.where("perfilId").equals(perfilId).toArray(), db.rutinas.where("perfilId").equals(perfilId).toArray(),
      db.prefs.where("perfilId").equals(perfilId).toArray(),
    ]);
    return new Set([
      ...bloques.filter((b) => !b.borrado).map((b) => b.ejercicioId),
      ...rutinas.filter((r) => !r.borrado).flatMap((r) => r.ejercicios.map((x) => x.ejercicioId)),
      ...prefs.filter((p) => p.favorito).map((p) => p.ejercicioId),
    ].filter((id) => repetida(id, catalogo.tresd)));
  }, [perfilId, catalogo]);

  const filtrar = (e: Ejercicio) =>
    (!repetida(e.id, catalogo.tresd) || !!usadas?.has(e.id)) &&
    (!musculo || e.principal.includes(musculo) || e.secundarios.includes(musculo)) &&
    (!material || e.material.split(", ").includes(material)) &&
    (!miGimnasio || disponible(e, ajustes.materiales)) && (!soloSi || soloSi(e));

  const hayFiltro = !!musculo || !!material;
  const propios = catalogo.lista.filter((e) => e.origen === "usuario" && filtrar(e)).map((e) => e.id);
  const resultados = useMemo(() => {
    if (q.trim()) return catalogo.buscar(q).map((id) => catalogo.porId.get(id)!).filter(filtrar);
    // Primero los que tienen 3D y, dentro de cada grupo, por nombre. Con un músculo elegido, antes los que lo tienen de principal.
    const l = catalogo.lista.filter(filtrar);
    const principal = (e: Ejercicio) => Number(!!musculo && !e.principal.includes(musculo));
    l.sort((a, b) => rango(a, catalogo.tresd) - rango(b, catalogo.tresd) || principal(a) - principal(b) || orden.compare(a.nombre, b.nombre));
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, musculo, material, miGimnasio, catalogo, soloSi, usadas]);

  const visibles = useFilasPorTandas(resultados.length, [q, musculo, material, miGimnasio].join("|"), enUrl);

  const seccion = (titulo: string, ids: string[]) => {
    const es = ids.map((id) => catalogo.porId.get(id)).filter((e): e is Ejercicio => !!e && !catalogo.retirados.has(e.id) && filtrar(e));
    return es.length ? renderSeccion(titulo, es) : null;
  };

  const tocar = (e: Ejercicio) => {
    if (!eligiendo) return onAbrir?.(e);
    if (!multi) return onElegir!([e.id]);
    setElegidos((l) => (l.includes(e.id) ? l.filter((x) => x !== e.id) : [...l, e.id]));
  };

  function renderSeccion(titulo: string, ejercicios: Ejercicio[]) {
    return (
      <section className="lista-seccion" key={titulo}>
        <h2 className="lista-titulo">{titulo}</h2>
        <ul className="filas">
          {ejercicios.map((e) => {
            const sel = elegidos.includes(e.id);
            return (
              <li key={e.id} className="fila-ej">
                <button className="fila-ej-btn" onClick={() => tocar(e)} aria-pressed={eligiendo && multi ? sel : undefined}>
                  <Miniatura e={e} />
                  <span className="fila-ej-texto">
                    <span className="fila-ej-nombre">{e.nombre}</span>
                    <span className="sec">{[e.principal.map((m) => tax.musculos[m]?.nombre).filter(Boolean).slice(0, 2).join(", ") || "Cardio", e.material].join(". ")}</span>
                  </span>
                  {eligiendo && multi && <span className={`disco disco-peq ${sel ? "lleno" : ""}`} aria-hidden="true"><Icono n="check" tam={18} /></span>}
                  {!eligiendo && <Icono n="der" className="tenue" />}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  const musculosOrdenados = Object.entries(tax.musculos);
  return (
    <div className={`lista-ej ${eligiendo ? "eligiendo" : ""}`}>
      <div className="buscador">
        <label className="campo-buscar">
          <Icono n="buscar" />
          <span className="solo-lector">Buscar ejercicio</span>
          <input type="search" value={texto} onChange={(ev) => setTexto(ev.target.value)} placeholder="Buscar en español o inglés…"
            enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} />
          {texto && <button className="icono-btn" onClick={() => setTexto("")} aria-label="Borrar búsqueda"><Icono n="x" /></button>}
        </label>
        <div className="chips" role="group" aria-label="Filtros">
          <button className="chip" aria-pressed={!!musculo} onClick={() => setHoja("musculo")}>
            {musculo ? tax.musculos[musculo]?.nombre : "Músculo"}<Icono n="abajo" tam={16} />
          </button>
          <button className="chip" aria-pressed={!!material} onClick={() => setHoja("material")}>
            {material ?? "Material"}<Icono n="abajo" tam={16} />
          </button>
          {ajustes.materiales && <button className="chip" aria-pressed={miGimnasio} onClick={() => setMiGimnasio(!miGimnasio)}>Mi gimnasio</button>}
          {hayFiltro && <button className="chip chip-quitar" onClick={() => { setMusculo(null); setMaterial(null); }}>Quitar filtros</button>}
        </div>
      </div>

      {/* El contenido crece hasta el final de la hoja: con pocos resultados, la barra de abajo sigue en el borde. */}
      <div className="lista-ej-contenido">
      {q.trim() || hayFiltro ? (
        <>
          <p className="sec contador" aria-live="polite">{resultados.length === 0 ? "Sin resultados. Prueba con otra palabra o quita filtros." : resultados.length === 1 ? "1 ejercicio" : `${resultados.length} ejercicios`}</p>
          {resultados.length > 0 && renderSeccion("Resultados", resultados.slice(0, Math.min(visibles, 300)))}
        </>
      ) : (
        <>
          {sugeridos && seccion(tituloSugeridos, sugeridos)}
          {seccion("Tus ejercicios", propios)}
          {seccion("Favoritos", favoritos)}
          {seccion("Recientes", recientes)}
          {renderSeccion("Todos", resultados.slice(0, visibles))}
        </>
      )}

      {!eligiendo && (
        <Link className="btn btn-sec btn-ancho crear-ej" to="/ejercicios/nuevo"><Icono n="mas" />Crear ejercicio propio</Link>
      )}
      </div>
      <AnimatePresence>
        {eligiendo && multi && elegidos.length > 0 && (
          <motion.div key="barra" className="barra-fija" initial={reducir ? { opacity: 0 } : { y: "100%" }} animate={reducir ? { opacity: 1 } : { y: 0 }}
            exit={reducir ? { opacity: 0 } : { y: "100%" }} transition={transicion.barra}>
            <button className="btn btn-primario btn-ancho" onClick={() => onElegir!(elegidos)}>
              {elegidos.length === 1 ? "Añadir 1 ejercicio" : `Añadir ${elegidos.length} ejercicios`}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <Hoja abierta={hoja === "musculo"} onCerrar={() => setHoja(null)} titulo="Músculo" alta>
        <ul className="opciones">
          <li><button className={!musculo ? "activa" : ""} onClick={() => { setMusculo(null); setHoja(null); }}>Todos</button></li>
          {musculosOrdenados.map(([id, m]) => (
            <li key={id}><button className={musculo === id ? "activa" : ""} onClick={() => { setMusculo(id); setHoja(null); }}>{m.nombre}</button></li>
          ))}
        </ul>
      </Hoja>
      <Hoja abierta={hoja === "material"} onCerrar={() => setHoja(null)} titulo="Material" alta>
        <ul className="opciones">
          <li><button className={!material ? "activa" : ""} onClick={() => { setMaterial(null); setHoja(null); }}>Todo</button></li>
          {tax.materiales.filter((m) => !m.includes(", ")).map((m) => (
            <li key={m}><button className={material === m ? "activa" : ""} onClick={() => { setMaterial(m); setHoja(null); }}>{m}</button></li>
          ))}
        </ul>
      </Hoja>
    </div>
  );
}
