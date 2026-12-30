import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { encogerFondo } from "./fondo";
import { Icono } from "./Icono";
import { transicion } from "./movimiento";

/**
 * Hoja inferior: sube con la curva de cajón de iOS, se cierra arrastrando el asa hacia abajo,
 * tocando el fondo o con Escape (y con la X, si `conCerrar`). Recupera el foco al cerrarse.
 * Se pinta en <body> (portal) para que, con fondo, la app pueda encogerse detrás (ui/fondo.ts).
 */
export function Hoja({ abierta, onCerrar, titulo, children, alta = false, sinFondo = false, conCerrar = false, className = "" }: {
  abierta: boolean; onCerrar: () => void; titulo: string; children: ReactNode; alta?: boolean; sinFondo?: boolean; conCerrar?: boolean; className?: string;
}) {
  const reducir = useReducedMotion();
  const drag = useDragControls();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const previo = useRef<Element | null>(null);

  useEffect(() => {
    if (!abierta) return;
    previo.current = document.activeElement;
    const t = setTimeout(() => panel.current?.focus(), 30);
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", tecla);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", tecla);
      (previo.current as HTMLElement | null)?.focus?.();
    };
  }, [abierta, onCerrar]);

  useEffect(() => (abierta && !sinFondo ? encogerFondo() : undefined), [abierta, sinFondo]);

  return createPortal(
    <AnimatePresence>
      {abierta && (
        <div className="hoja-capa" role="presentation">
          {!sinFondo && (
            <motion.div className="hoja-fondo" aria-hidden="true" onClick={onCerrar} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          )}
          <motion.div
            ref={panel}
            className={`hoja ${alta ? "hoja-alta" : ""} ${className}`}
            role="dialog" aria-modal={!sinFondo} aria-labelledby={id} tabIndex={-1}
            initial={reducir ? { opacity: 0 } : { y: "100%" }}
            animate={reducir ? { opacity: 1 } : { y: 0 }}
            exit={reducir ? { opacity: 0 } : { y: "100%" }}
            transition={transicion.hoja}
            drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 90 || i.velocity.y > 500) onCerrar(); }}
          >
            <div className="hoja-asa" onPointerDown={(e) => drag.start(e)} aria-hidden="true"><span /></div>
            {conCerrar ? (
              <div className="hoja-cab">
                <h2 id={id} className="hoja-titulo">{titulo}</h2>
                <button className="icono-btn" onClick={onCerrar} aria-label="Cerrar"><Icono n="x" /></button>
              </div>
            ) : <h2 id={id} className="hoja-titulo">{titulo}</h2>}
            <div className="hoja-cuerpo">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
