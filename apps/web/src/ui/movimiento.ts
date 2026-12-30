import { useEffect, useState } from "react";
import type { Transition } from "motion/react";

/** Curvas de DESIGN.md §7 (las mismas que los tokens --ease-* de tokens.css). */
export const curva = {
  /** Entradas y respuestas a un toque. */
  salida: [0.23, 1, 0.32, 1],
  /** Movimiento de algo que ya está en pantalla. */
  enMedio: [0.77, 0, 0.175, 1],
  /** Hojas, teclado y pantallas que entran: cajón de iOS. */
  cajon: [0.32, 0.72, 0, 1],
} as const;

export const transicion = {
  /** Hojas inferiores. */
  hoja: { duration: 0.36, ease: curva.cajon },
  /** Teclado y barras que suben desde abajo. */
  barra: { duration: 0.3, ease: curva.cajon },
  /** Páginas que entran de lado o suben. */
  pagina: { duration: 0.36, ease: curva.cajon },
  /** Aparición corta de un elemento. */
  rapida: { duration: 0.2, ease: curva.salida },
  /** Cajas que siguen el alto de su contenido (ui/AlturaSuave.tsx): muelle sin rebote, que se puede interrumpir. */
  altura: { type: "spring", duration: 0.4, bounce: 0 },
  /** Marcas que se desplazan (pestaña activa, selector segmentado): muelle sin rebote visible. */
  marca: { type: "spring", duration: 0.32, bounce: 0.12 },
} satisfies Record<string, Transition>;

const vistos = new Set<string>();
/**
 * Verdadero solo la primera vez que se monta `clave` en esta sesión. Las entradas escalonadas
 * se ven una vez: en una pantalla que se abre veinte veces al día, repetidas, solo estorban.
 */
export function usePrimeraVez(clave: string) {
  const [primera] = useState(() => !vistos.has(clave));
  useEffect(() => { vistos.add(clave); }, [clave]);
  return primera;
}

/** Entrada escalonada de los bloques de una pestaña (ui/Entrada.tsx): 12 px y fundido, 40 ms entre uno y otro. */
export const escalon = { separacion: 0.04, desplazamiento: 12, transicion: { duration: 0.32, ease: curva.salida } } as const;
