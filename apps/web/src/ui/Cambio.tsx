import { AnimatePresence, motion, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { curva } from "./movimiento";

const VARIANTES: Variants = {
  entra: (s: number) => ({ opacity: 0, x: s * 20 }),
  quieto: { opacity: 1, x: 0, transition: { duration: 0.22, ease: curva.salida } },
  sale: (s: number) => ({ opacity: 0, x: s * -20, transition: { duration: 0.12, ease: curva.salida } }),
};

/**
 * Contenido que se sustituye por otro (otra pestaña, otro mes, otro periodo): el viejo sale hacia un lado
 * y el nuevo entra por el contrario, a la vez. `sentido` 1 = avanzar, −1 = retroceder, 0 = solo fundido.
 * El que sale deja de ocupar sitio en el acto, así la página no salta.
 */
export function Cambio({ clave, sentido = 0, children, className = "" }: { clave: string; sentido?: number; children: ReactNode; className?: string }) {
  return (
    <div className={`cambio ${className}`}>
      <AnimatePresence mode="popLayout" initial={false} custom={sentido}>
        <motion.div key={clave} custom={sentido} variants={VARIANTES} initial="entra" animate="quieto" exit="sale">
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
