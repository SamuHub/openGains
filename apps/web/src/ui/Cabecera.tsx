import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { transicion } from "./movimiento";

/** Los títulos se escriben en mayúsculas (CSS) y terminan en punto, como en la referencia. */
export function ConPunto({ texto }: { texto: string }) {
  return <>{texto}{!/[.!?…:)]$/.test(texto.trim()) && <span aria-hidden="true">.</span>}</>;
}

/**
 * Tamaño de letra (px) con el que el texto de `ref` cabe en una línea de su contenedor: `max` si cabe y, si no,
 * lo que haga falta hasta `min`. Si ni con `min` cabe, devuelve `min` con `envolver` para que salte de línea.
 * Se mide con el tamaño máximo y se escala en proporción (el espaciado va en em, así que escala igual).
 */
export function useEnUnaLinea<T extends HTMLElement>(texto: string, max: number, min: number) {
  const ref = useRef<T>(null);
  const [res, setRes] = useState<{ tam: number; envolver: boolean }>({ tam: max, envolver: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const { fontSize, whiteSpace, display } = el.style;
      Object.assign(el.style, { fontSize: `${max}px`, whiteSpace: "nowrap", display: "inline-block" });
      const natural = el.getBoundingClientRect().width;
      Object.assign(el.style, { fontSize, whiteSpace, display });
      const ancho = el.parentElement?.clientWidth ?? natural;
      if (!natural || !ancho) return;
      const tam = natural <= ancho ? max : Math.floor((max * ancho) / natural * 0.98);
      setRes(tam >= min ? { tam, envolver: false } : { tam: min, envolver: true });
    };
    medir();
    let vivo = true;
    void document.fonts?.ready.then(() => vivo && medir());
    const o = new ResizeObserver(medir);
    if (el.parentElement) o.observe(el.parentElement);
    return () => { vivo = false; o.disconnect(); };
  }, [texto, max, min]);
  return [ref, res] as const;
}

/** Verdadero cuando el elemento ha salido por arriba de la pantalla. */
export function usePasado<T extends Element>() {
  const ref = useRef<T>(null);
  const [pasado, setPasado] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => e && setPasado(!e.isIntersecting && e.boundingClientRect.top < 0));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, pasado] as const;
}

/**
 * Cabecera de sección: contexto opcional, título grande y, a la derecha, sus botones de icono (la inicial del
 * perfil, la última). Al hacer scroll, el título se recoge en una barra compacta arriba (DESIGN.md §7).
 */
export function Cabecera({ titulo, contexto, children }: { titulo: string; contexto?: string; children?: ReactNode }) {
  const [ref, pasado] = usePasado<HTMLHeadingElement>();
  return (
    <header className="cab-pagina cab-seccion">
      <div className="cab-seccion-titulo">
        {contexto && <p className="contexto">{contexto}</p>}
        <h1 ref={ref}><ConPunto texto={titulo} /></h1>
      </div>
      {children && <div className="cab-seccion-acciones">{children}</div>}
      <BarraCompacta visible={pasado} titulo={titulo} />
    </header>
  );
}

/** Barra compacta con el título, arriba, cuando el título grande ha salido de la pantalla. */
export function BarraCompacta({ visible, titulo }: { visible: boolean; titulo: string }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div className="cab-compacta" aria-hidden="true" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }} transition={transicion.rapida}>
          <span><ConPunto texto={titulo} /></span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
