import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { transicion } from "./movimiento";

/**
 * Caja que sigue el alto de su contenido con un muelle sin rebote: cuando lo de dentro crece o encoge (un desplegable que
 * se abre, un resumen que cambia por otro más largo), la caja se estira hasta la nueva medida en vez de saltar.
 * El muelle se puede interrumpir: tocando seguido, va hacia la última medida sin cortes.
 * Con movimiento reducido, el alto cambia en el acto (los fundidos de dentro se mantienen).
 */
export function AlturaSuave({ children, className = "" }: { children: ReactNode; className?: string }) {
  const dentro = useRef<HTMLDivElement>(null);
  const [alto, setAlto] = useState<number | "auto">("auto");
  const reducir = useReducedMotion();
  useLayoutEffect(() => {
    const el = dentro.current;
    if (!el) return;
    const medir = () => setAlto(el.offsetHeight);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <motion.div className={`altura-suave ${className}`} initial={false} animate={{ height: alto }} transition={reducir ? { duration: 0 } : transicion.altura}>
      <div ref={dentro} className="altura-suave-dentro">{children}</div>
    </motion.div>
  );
}
