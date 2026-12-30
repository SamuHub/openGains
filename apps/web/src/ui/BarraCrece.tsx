import { motion } from "motion/react";
import { curva, usePrimeraVez } from "./movimiento";

/**
 * Relleno de una barra de progreso (`.mov-barra`). La primera vez en la sesión crece desde cero;
 * después, solo se mueve cuando cambia el valor.
 */
export function BarraCrece({ valor, clave }: { valor: number; clave: string }) {
  const primera = usePrimeraVez(clave);
  const v = Math.max(0, Math.min(1, valor));
  return (
    <motion.i initial={primera ? { scaleX: 0 } : false} animate={{ scaleX: v }}
      transition={{ duration: primera ? 0.6 : 0.3, ease: curva.salida, delay: primera ? 0.15 : 0 }} />
  );
}
