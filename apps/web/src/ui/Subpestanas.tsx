import { motion } from "motion/react";
import { useId } from "react";
import { transicion } from "./movimiento";

/**
 * Pestañas de texto subrayadas para las subsecciones (Comida › Día y Progreso, Gym › …). El subrayado
 * de tinta se desliza a la elegida con el muelle de las marcas.
 */
export function Subpestanas<T extends string>({ opciones, valor, onElegir, etiqueta }: {
  opciones: [T, string][]; valor: T; onElegir: (v: T) => void; etiqueta: string;
}) {
  const id = useId();
  return (
    <div className="subpestanas" role="tablist" aria-label={etiqueta}>
      {opciones.map(([v, texto]) => (
        <button key={v} type="button" role="tab" aria-selected={v === valor} onClick={() => onElegir(v)}>
          {texto}
          {v === valor && <motion.i className="subpestana-marca" layoutId={`subpestana-${id}`} transition={transicion.marca} />}
        </button>
      ))}
    </div>
  );
}
