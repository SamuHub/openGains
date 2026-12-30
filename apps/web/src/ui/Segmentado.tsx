import { motion } from "motion/react";
import { type ReactNode, useId } from "react";
import { transicion } from "./movimiento";

/**
 * Selector segmentado: la marca de la opción activa se desliza hasta la nueva (con movimiento reducido,
 * el muelle se queda en un cambio directo porque Motion omite el desplazamiento).
 */
export function Segmentado<T extends string>({ opciones, valor, onElegir, etiqueta, etiquetadoPor, rol = "radio", className = "" }: {
  /** Valor, contenido y, si el contenido no se lee solo (un icono o un número), su nombre accesible. */
  opciones: readonly (readonly [T, ReactNode, string?])[];
  valor: T | null;
  onElegir: (v: T) => void;
  etiqueta?: string;
  etiquetadoPor?: string;
  /** «radio» para elegir un valor; «tab» cuando cambia la sección visible. */
  rol?: "radio" | "tab";
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`seg ${className}`} role={rol === "radio" ? "radiogroup" : "tablist"} aria-label={etiqueta} aria-labelledby={etiquetadoPor}>
      {opciones.map(([v, texto, nombre]) => {
        const activa = v === valor;
        return (
          <button key={v} type="button" role={rol} aria-label={nombre} onClick={() => onElegir(v)}
            {...(rol === "radio" ? { "aria-checked": activa } : { "aria-selected": activa })}>
            {activa && <motion.span layoutId={`seg${id}`} className="seg-marca" transition={transicion.marca} aria-hidden="true" />}
            {texto}
          </button>
        );
      })}
    </div>
  );
}
