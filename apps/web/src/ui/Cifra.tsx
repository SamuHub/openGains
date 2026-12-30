import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { curva } from "./movimiento";

const fmt = new Intl.NumberFormat("es-ES");

/**
 * Cifra que rueda hasta su nuevo valor cuando cambia (calorías, km). La primera vez se muestra tal cual.
 * No se usa en el temporizador ni en los cronómetros: ahí la cifra corre sin animación (DESIGN.md §7).
 */
export function CifraRueda({ valor, formato = (n) => fmt.format(Math.round(n)), className }: {
  valor: number; formato?: (n: number) => string; className?: string;
}) {
  const reducir = useReducedMotion();
  const mv = useMotionValue(valor);
  const texto = useTransform(mv, formato);
  const previo = useRef(valor);
  useEffect(() => {
    if (previo.current === valor) return;
    previo.current = valor;
    if (reducir) { mv.set(valor); return; }
    const c = animate(mv, valor, { duration: 0.5, ease: curva.salida });
    return () => c.stop();
  }, [valor, reducir, mv]);
  return <motion.span className={className}>{texto}</motion.span>;
}
