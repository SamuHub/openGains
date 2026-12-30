import { duracion, type Sesion } from "@opengains/core";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ajustarDescanso, quitarDescanso } from "../db/entreno";
import { useEstado } from "../estado";
import { sonarFinDescanso, vibrar } from "../lib/dispositivo";
import { hablar } from "../lib/voz";
import { transicion } from "../ui/movimiento";

/** Segundos restantes de descanso, recalculados desde la marca de tiempo (sobrevive a cerrar la app). */
export function useRestante(sesion: Sesion) {
  const [ahora, setAhora] = useState(Date.now());
  const hasta = sesion.descansoHasta ?? null;
  useEffect(() => {
    if (!hasta) return;
    setAhora(Date.now());
    const t = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(t);
  }, [hasta]);
  return hasta ? Math.ceil((hasta - ahora) / 1000) : null;
}

/**
 * Aviso al terminar (sonido, vibración y, con nombre, voz), una sola vez por descanso. Después se retira
 * la barra; con `mantener` se queda en «Listo» (Modo Pareja, mientras sigue el descanso del acompañante).
 */
export function useAvisoFin(sesion: Sesion, restante: number | null, opciones: { nombre?: string; mantener?: boolean } = {}) {
  const { ajustes } = useEstado();
  const { nombre, mantener = false } = opciones;
  const avisado = useRef<number | null>(null);
  useEffect(() => {
    const hasta = sesion.descansoHasta;
    if (!hasta || restante === null || restante > 0 || avisado.current === hasta) return;
    avisado.current = hasta;
    // Si la app estaba cerrada y vuelves mucho después, no suena.
    if (Date.now() - hasta < 5000) {
      if (ajustes.sonido) sonarFinDescanso();
      if (ajustes.vibracion) vibrar([200, 100, 200]);
      // Con dos descansos, el pitido no dice a quién le toca.
      if (nombre && ajustes.voz) setTimeout(() => hablar(`${nombre}, siguiente serie`), 600);
    }
  }, [restante, sesion.descansoHasta, ajustes.sonido, ajustes.vibracion, ajustes.voz, nombre]);
  const terminado = restante !== null && restante <= 0;
  useEffect(() => {
    if (!terminado || mantener) return;
    const t = setTimeout(() => quitarDescanso(sesion.id), 1500);
    return () => clearTimeout(t);
  }, [terminado, mantener, sesion.id]);
}

export function BarraDescanso({ sesion, restante }: { sesion: Sesion; restante: number }) {
  const reducir = useReducedMotion();
  const total = sesion.descansoDuracion ?? 1;
  const ajustar = (d: number) => ajustarDescanso(sesion.id, d);
  const fin = restante <= 0;
  return (
    <motion.div className={`descanso ${fin ? "fin" : ""} ${restante <= 3 && !fin ? "ultimos" : ""}`} role="timer" aria-label="Descanso"
      initial={reducir ? { opacity: 0 } : { y: "100%" }} animate={reducir ? { opacity: 1 } : { y: 0 }} exit={reducir ? { opacity: 0 } : { y: "100%" }}
      transition={transicion.barra}>
      <div className="descanso-fila">
        <Anillo parte={restante / total}>
          <span className="cifra num" aria-live={fin ? "assertive" : "off"}>{fin ? "¡Listo!" : duracion(restante)}</span>
        </Anillo>
        <span className="solo-lector">{fin ? "Siguiente serie" : `Descanso de ${duracion(total)}`}</span>
        {!fin && <>
          <button className="descanso-ajuste num" onClick={() => ajustar(-15)} aria-label="Restar 15 segundos">−15</button>
          <button className="descanso-ajuste num" onClick={() => ajustar(15)} aria-label="Sumar 15 segundos">+15</button>
        </>}
        <span className="crece" />
        <button className="descanso-saltar" onClick={() => quitarDescanso(sesion.id)} >Saltar</button>
      </div>
    </motion.div>
  );
}

/** Anillo rojo que se vacía con el descanso, con la cifra dentro. */
function Anillo({ parte, children }: { parte: number; children: ReactNode }) {
  const p = Math.max(0, Math.min(1, parte));
  return (
    <span className="descanso-anillo">
      <svg viewBox="0 0 56 56" aria-hidden="true">
        <circle className="pista" cx="28" cy="28" r="25" />
        <circle className="avance" cx="28" cy="28" r="25" pathLength={100} strokeDasharray="100" strokeDashoffset={100 * (1 - p)} />
      </svg>
      {children}
    </span>
  );
}

export interface TitularDescanso { sesion: Sesion; nombre: string; n: 1 | 2 }

/**
 * Modo Pareja: los dos descansos a la vez en la barra inferior, cada uno con el nombre de su titular y
 * siempre en el mismo orden. Quien termina antes queda en «Listo» mientras sigue la cuenta del otro.
 */
export function BarraDescansosPareja({ titulares }: { titulares: [TitularDescanso, TitularDescanso] }) {
  const reducir = useReducedMotion();
  const [a, b] = titulares;
  const ra = useRestante(a.sesion), rb = useRestante(b.sesion);
  useAvisoFin(a.sesion, ra, { nombre: a.nombre, mantener: rb !== null && rb > 0 });
  useAvisoFin(b.sesion, rb, { nombre: b.nombre, mantener: ra !== null && ra > 0 });
  const filas = ([[a, ra], [b, rb]] as const).filter(([, r]) => r !== null) as [TitularDescanso, number][];
  return (
    <AnimatePresence>
      {filas.length > 0 && (
        <motion.div key="d" className="descanso descanso-pareja" role="group" aria-label="Descansos"
          initial={reducir ? { opacity: 0 } : { y: "100%" }} animate={reducir ? { opacity: 1 } : { y: 0 }} exit={reducir ? { opacity: 0 } : { y: "100%" }}
          transition={transicion.barra}>
          {filas.map(([t, r]) => <FilaDescanso key={t.sesion.id} titular={t} restante={r} />)}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FilaDescanso({ titular: { sesion, nombre, n }, restante }: { titular: TitularDescanso; restante: number }) {
  const total = sesion.descansoDuracion ?? 1;
  const fin = restante <= 0;
  return (
    <div className={`descanso-titular ${fin ? "fin" : ""} ${restante <= 3 && !fin ? "ultimos" : ""}`} role="timer" aria-label={`Descanso de ${nombre}`}>
      <div className="pista"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, restante / total))})` }} /></div>
      <div className="descanso-fila">
        <div className="crece titular">
          <span className="etq"><span className={`punto-persona persona-${n}`} aria-hidden="true" />{nombre}</span>
          <span className="cifra num" aria-live={fin ? "assertive" : "off"}>{fin ? "Listo" : duracion(restante)}</span>
        </div>
        {!fin && <>
          <button className="btn btn-sec" onClick={() => ajustarDescanso(sesion.id, -15)} aria-label={`Restar 15 segundos a ${nombre}`}>−15</button>
          <button className="btn btn-sec" onClick={() => ajustarDescanso(sesion.id, 15)} aria-label={`Sumar 15 segundos a ${nombre}`}>+15</button>
        </>}
        <button className="btn btn-sec" onClick={() => quitarDescanso(sesion.id)}
          aria-label={fin ? `Cerrar el descanso de ${nombre}` : `Saltar el descanso de ${nombre}`}>{fin ? "Cerrar" : "Saltar"}</button>
      </div>
    </div>
  );
}
