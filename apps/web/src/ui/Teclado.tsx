import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { Icono } from "./Icono";
import { transicion } from "./movimiento";

export type Campo = "kg" | "reps" | "segundos" | "metros" | "respiraciones";
/** Campos del teclado: los del gym, los gramos de Ajustar comida y las cifras de la báscula. */
export type CampoTeclado = Campo | "gramos" | "pesada" | "porcentaje" | "kcal";

export const AJUSTES: Record<CampoTeclado, { etiqueta: string; pasos: number[] }> = {
  kg: { etiqueta: "peso", pasos: [-5, -2.5, -1.25, 1.25, 2.5, 5] },
  reps: { etiqueta: "repeticiones", pasos: [-1, 1] },
  segundos: { etiqueta: "tiempo", pasos: [-15, -5, 5, 15] },
  metros: { etiqueta: "distancia", pasos: [-0.5, -0.1, 0.1, 0.5] },
  respiraciones: { etiqueta: "respiraciones", pasos: [-1, 1] },
  gramos: { etiqueta: "cantidad", pasos: [-50, -10, 10, 50] },
  pesada: { etiqueta: "peso", pasos: [-1, -0.1, 0.1, 1] },
  porcentaje: { etiqueta: "porcentaje", pasos: [-1, -0.1, 0.1, 1] },
  kcal: { etiqueta: "kcal", pasos: [-50, -10, 10, 50] },
};

const fmt = (n: number) => (n > 0 ? "+" : "−") + String(Math.abs(n)).replace(".", ",");

/** Teclado numérico propio. No usa el teclado del sistema, así no tapa la fila activa. */
export function Teclado({ titulo, anterior, campo, siguiente, onTecla, onAjuste, onSiguiente, onCerrar, onDiscos, rueda, pista }: {
  titulo: string; anterior: string | null; campo: CampoTeclado; siguiente: string;
  onTecla: (t: string) => void; onAjuste: (d: number) => void; onSiguiente: () => void; onCerrar: () => void; onDiscos?: () => void;
  /** En lugar de los botones de sumar y restar (los gramos llevan una rueda). */
  rueda?: ReactNode;
  /** Qué número se apunta al escribir el peso. En los demás campos solo guarda el sitio, para que el teclado no salte. */
  pista?: string;
}) {
  const reducir = useReducedMotion();
  const decimal = campo !== "reps" && campo !== "segundos" && campo !== "respiraciones" && campo !== "kcal";
  return (
    <motion.div className="teclado" role="dialog" aria-label={`Teclado: ${titulo}`}
      initial={reducir ? { opacity: 0 } : { y: "100%" }} animate={reducir ? { opacity: 1 } : { y: 0 }} exit={reducir ? { opacity: 0 } : { y: "100%" }}
      transition={transicion.barra}>
      <div className="teclado-cab">
        <b>{titulo}</b>
        {anterior && <span className="sec">Anterior: {anterior}</span>}
      </div>
      {pista && <p className={`teclado-pista ${campo === "kg" ? "" : "oculta"}`}>{pista}</p>}
      {rueda ?? (
        <div className="teclado-ajustes" style={{ gridTemplateColumns: `repeat(${AJUSTES[campo].pasos.length}, 1fr)` }}>
          {AJUSTES[campo].pasos.map((d) => (
            <button key={d} onClick={() => onAjuste(d)} aria-label={`${d > 0 ? "Sumar" : "Restar"} ${String(Math.abs(d)).replace(".", ",")}`}>{fmt(d)}</button>
          ))}
        </div>
      )}
      <div className="teclas">
        {["1", "2", "3"].map((t) => <button key={t} onClick={() => onTecla(t)}>{t}</button>)}
        <button className="accion" onClick={() => onTecla("borrar")} aria-label="Borrar"><Icono n="borrar" /></button>
        {["4", "5", "6"].map((t) => <button key={t} onClick={() => onTecla(t)}>{t}</button>)}
        <button className="sig" onClick={onSiguiente}>{siguiente}</button>
        {["7", "8", "9"].map((t) => <button key={t} onClick={() => onTecla(t)}>{t}</button>)}
        <button onClick={() => onTecla(",")} disabled={!decimal} aria-label="Coma decimal">,</button>
        <button onClick={() => onTecla("0")}>0</button>
        {onDiscos ? <button className="accion" onClick={onDiscos}>Discos</button> : <span />}
        <button className="accion" onClick={onCerrar}>Ocultar</button>
      </div>
    </motion.div>
  );
}
