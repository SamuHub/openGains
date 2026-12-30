import { motion, type Variants } from "motion/react";
import { useState, type ReactNode } from "react";
import { useNavigationType } from "react-router";
import { escalon } from "./movimiento";

let primeraCarga = true;

/**
 * Bloques que entran escalonados al abrir una pestaña o una pantalla (DESIGN.md §7). Al volver atrás
 * (navegación POP) no se repite: la pantalla aparece tal como se dejó. Cada bloque animado es un <Paso>.
 */
export function Escalonado({ children, className, as = "div" }: { children: ReactNode; className?: string; as?: "div" | "main" | "section" | "ul" }) {
  const tipo = useNavigationType();
  const [animar] = useState(() => { const a = primeraCarga || tipo !== "POP"; primeraCarga = false; return a; });
  const M = motion[as];
  return (
    <M className={className} initial={animar ? "oculto" : false} animate="visible"
      variants={{ visible: { transition: { staggerChildren: escalon.separacion } } }}>
      {children}
    </M>
  );
}

const paso: Variants = {
  oculto: { opacity: 0, y: escalon.desplazamiento },
  visible: { opacity: 1, y: 0, transition: escalon.transicion },
};

/** Un bloque dentro de <Escalonado>. */
export function Paso({ children, className, as = "div", ...resto }: {
  children: ReactNode; className?: string; as?: "div" | "section" | "li" | "article"; "aria-labelledby"?: string; "aria-label"?: string;
}) {
  const M = motion[as];
  return <M className={className} variants={paso} {...resto}>{children}</M>;
}
