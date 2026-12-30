import { numero } from "@opengains/core";
import { motion, useReducedMotion } from "motion/react";
import { CifraRueda } from "./Cifra";
import { curva, usePrimeraVez } from "./movimiento";

const TAM = 120, GROSOR = 14, R = (TAM - GROSOR) / 2;

/**
 * Anillo de pasos de Inicio: un arco rojo de los pasos frente al objetivo que, al pasarlo, da una segunda vuelta
 * más oscura; la cifra va dentro. Se llena la primera vez que se ve en la sesión; con `prefers-reduced-motion`, sale
 * ya lleno. Sin objetivo, solo la pista y la cifra.
 */
export function AnilloPasos({ pasos, objetivo }: { pasos: number; objetivo: number | null }) {
  const reducir = useReducedMotion();
  const primera = usePrimeraVez("inicio-anillo");
  const animar = primera && !reducir;
  const p = objetivo ? pasos / objetivo : 0;
  const vuelta1 = Math.min(1, p), vuelta2 = Math.min(1, Math.max(0, p - 1));
  const arco = (valor: number, clase: string, retraso: number) => valor > 0 && (
    <motion.circle className={clase} cx={TAM / 2} cy={TAM / 2} r={R}
      initial={animar ? { pathLength: 0 } : false} animate={{ pathLength: valor }}
      transition={{ duration: 0.9 * Math.max(valor, 0.3), ease: curva.salida, delay: animar ? retraso : 0 }} />
  );
  const etiqueta = objetivo
    ? `${numero(pasos, 0)} pasos de ${numero(objetivo, 0)}${p >= 1 ? ", objetivo cumplido" : ""}`
    : `${numero(pasos, 0)} pasos hoy`;
  return (
    <figure className="anillo-pasos" role="img" aria-label={etiqueta}>
      <svg viewBox={`0 0 ${TAM} ${TAM}`} aria-hidden="true">
        <g transform={`rotate(-90 ${TAM / 2} ${TAM / 2})`}>
          <circle className="anillo-pista" cx={TAM / 2} cy={TAM / 2} r={R} />
          {arco(vuelta1, "anillo-vuelta", 0.15)}
          {arco(vuelta2, "anillo-vuelta anillo-segunda", 1)}
        </g>
      </svg>
      <span className="anillo-cifra" aria-hidden="true">
        <CifraRueda valor={pasos} formato={(v) => numero(v, 0)} className="num" />
        <small>pasos</small>
      </span>
    </figure>
  );
}
