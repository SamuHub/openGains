import { AnimatePresence, motion } from "motion/react";
import { Icono, type NombreIcono } from "./Icono";
import { transicion } from "./movimiento";

/**
 * Selector de opción en mosaico: cada opción con su icono en un cuadrado; la elegida, con fondo
 * crema y una insignia redonda de check en rojo.
 */
export function Opciones<T extends string>({ opciones, valor, onElegir, etiquetadoPor }: {
  opciones: readonly (readonly [T, string, NombreIcono])[];
  valor: T | null;
  onElegir: (v: T) => void;
  etiquetadoPor: string;
}) {
  return (
    <div className="mosaico-opciones" role="radiogroup" aria-labelledby={etiquetadoPor}>
      {opciones.map(([v, texto, icono]) => {
        const activa = v === valor;
        return (
          <button key={v} type="button" role="radio" aria-checked={activa} className="opcion-mosaico" onClick={() => onElegir(v)}>
            <Icono n={icono} />
            <span>{texto}</span>
            <AnimatePresence initial={false}>
              {activa && (
                <motion.span className="opcion-check" aria-hidden="true" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }} transition={transicion.rapida}>
                  <Icono n="check" tam={14} />
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        );
      })}
    </div>
  );
}
