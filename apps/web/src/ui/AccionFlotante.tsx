import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { Icono } from "./Icono";
import { transicion } from "./movimiento";

/**
 * Botón principal flotante (DESIGN.md §4 y §7): píldora de tinta que sube cuando hay algo que hacer
 * y baja cuando no. A la derecha, una píldora interior con la cifra o, si no hay, una flecha.
 * Si ya está a la vista al abrirse la pantalla, llega con ella, sin subir por su cuenta.
 */
export function AccionFlotante({ visible, onClick, children, cifra, disabled }: {
  visible: boolean; onClick: () => void; children: ReactNode; cifra?: ReactNode; disabled?: boolean;
}) {
  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.button type="button" className="accion-flotante" onClick={onClick} disabled={disabled}
          initial={{ y: "160%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "160%", opacity: 0 }} transition={transicion.barra}>
          <span>{children}</span>
          <span className="accion-interior">{cifra ?? <Icono n="flecha" />}</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
