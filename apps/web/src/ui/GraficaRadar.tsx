import { numero } from "@opengains/core";
import { motion, useReducedMotion } from "motion/react";
import { curva, usePrimeraVez } from "./movimiento";

export interface EjeRadar { id: string; nombre: string; valor: number; previo?: number }

const ANCHO = 340, ALTO = 300, CX = ANCHO / 2, CY = 150, R = 96;
const CAMBIO = { duration: 0.35, ease: curva.salida };
const ANILLOS = [0.25, 0.5, 0.75, 1];

/**
 * Radar (araña): una esquina por eje y el polígono rojo con los valores; el del periodo anterior, en tinta discontinua.
 * La escala es la del mayor valor de los dos: lo que cuenta es la forma, el equilibrio entre ejes.
 * Cada esquina es un botón (nombre y cifra) que llama a `onEje`. Aparece creciendo desde el centro la primera vez en la sesión.
 */
export function GraficaRadar({ ejes, etiqueta, fmt = (n) => numero(n, 1), onEje, claveSesion = "radar" }: {
  ejes: EjeRadar[]; etiqueta: string; fmt?: (n: number) => string; onEje?: (id: string) => void; claveSesion?: string;
}) {
  const reducir = useReducedMotion();
  const primera = usePrimeraVez(claveSesion);
  const n = ejes.length;
  const max = Math.max(1, ...ejes.flatMap((e) => [e.valor, e.previo ?? 0]));
  const angulo = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const punto = (i: number, r: number) => [CX + r * Math.cos(angulo(i)), CY + r * Math.sin(angulo(i))] as const;
  const camino = (r: (i: number) => number) => ejes.map((_, i) => { const [x, y] = punto(i, r(i)); return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`; }).join("") + "Z";
  const actual = camino((i) => (ejes[i]!.valor / max) * R);
  const centro = camino(() => 0);
  const hayPrevio = ejes.some((e) => e.previo != null && e.previo > 0);
  const previo = camino((i) => ((ejes[i]!.previo ?? 0) / max) * R);
  const crecer = primera && !reducir;

  return (
    <svg className="radar" viewBox={`0 0 ${ANCHO} ${ALTO}`} role="group" aria-label={etiqueta}>
      {ANILLOS.map((a) => <path key={a} className="radar-anillo" d={camino(() => a * R)} />)}
      {ejes.map((e, i) => { const [x, y] = punto(i, R); return <line key={e.id} className="radar-radio" x1={CX} y1={CY} x2={x} y2={y} />; })}
      {hayPrevio && (
        <motion.path className="radar-previo" initial={crecer ? { d: centro, opacity: 0 } : false} animate={{ d: previo, opacity: 1 }}
          transition={{ d: crecer ? { duration: 0.6, ease: curva.salida } : CAMBIO, opacity: { duration: 0.3 } }} />
      )}
      <motion.path className="radar-area" initial={crecer ? { d: centro } : false} animate={{ d: actual }}
        transition={crecer ? { duration: 0.6, ease: curva.salida, delay: 0.1 } : CAMBIO} />
      {ejes.map((e, i) => {
        const [x, y] = punto(i, (e.valor / max) * R);
        const [cx, cy] = punto(i, crecer ? 0 : (e.valor / max) * R);
        return e.valor > 0 && (
          <motion.circle key={e.id} className="radar-punto" r={3.5} initial={{ cx, cy }} animate={{ cx: x, cy: y }}
            transition={crecer ? { duration: 0.6, ease: curva.salida, delay: 0.1 } : CAMBIO} />
        );
      })}
      {ejes.map((e, i) => {
        const c = Math.cos(angulo(i)), s = Math.sin(angulo(i));
        const [x, y] = punto(i, R + 16);
        const ancla = c > 0.3 ? "start" : c < -0.3 ? "end" : "middle";
        // Arriba, el bloque crece hacia arriba; abajo, hacia abajo; a los lados, centrado en la esquina.
        const yNombre = s < -0.9 ? y - 18 : s > 0.9 ? y + 6 : y - 8;
        const texto = `${e.nombre}: ${fmt(e.valor)}${e.previo != null ? `, antes ${fmt(e.previo)}` : ""}`;
        const ax = ancla === "start" ? x - 6 : ancla === "end" ? x - 70 : x - 38;
        return (
          <g key={e.id} className="radar-eje" role={onEje ? "button" : undefined} tabIndex={onEje ? 0 : undefined} aria-label={texto}
            onClick={onEje && (() => onEje(e.id))}
            onKeyDown={onEje && ((ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); onEje(e.id); } })}>
            <rect className="radar-toque" x={ax} y={yNombre - 18} width={76} height={48} rx={8} />
            <text className="radar-nombre" x={x} y={yNombre} textAnchor={ancla} dominantBaseline="middle">{e.nombre}</text>
            <text className="radar-valor num" x={x} y={yNombre + 18} textAnchor={ancla} dominantBaseline="middle">{fmt(e.valor)}</text>
          </g>
        );
      })}
    </svg>
  );
}
