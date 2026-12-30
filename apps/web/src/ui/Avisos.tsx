import { AnimatePresence, motion } from "motion/react";
import { createContext, use, useCallback, useRef, useState, type ReactNode } from "react";
import { transicion } from "./movimiento";

interface Aviso { id: number; texto: string; accion?: { etiqueta: string; fn: () => void }; ms: number }
const Ctx = createContext<(a: Omit<Aviso, "id" | "ms"> & { ms?: number }) => void>(() => {});
const CtxRetirar = createContext<() => void>(() => {});

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const sig = useRef(0);
  const avisar = useCallback((a: Omit<Aviso, "id" | "ms"> & { ms?: number }) => {
    const id = ++sig.current, ms = a.ms ?? 4000;
    setAvisos((l) => [...l.slice(-1), { ...a, id, ms }]);
    setTimeout(() => setAvisos((l) => l.filter((x) => x.id !== id)), ms);
  }, []);
  const retirar = useCallback(() => setAvisos((l) => l.filter((x) => !x.accion)), []);
  return (
    <CtxRetirar value={retirar}><Ctx value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        <AnimatePresence>
          {avisos.map((a) => (
            <motion.div key={a.id} className="aviso" layout initial={{ opacity: 0, y: -16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.97 }} transition={transicion.rapida}>
              <span>{a.texto}</span>
              {a.accion && (
                <button className="aviso-accion" onClick={() => { a.accion!.fn(); setAvisos((l) => l.filter((x) => x.id !== a.id)); }}>
                  {a.accion.etiqueta}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx></CtxRetirar>
  );
}

export const useAvisos = () => use(Ctx);
/** Retira los avisos con «Deshacer», cuando lo que deshacen ya no tiene sentido. */
export const useRetirarDeshacer = () => use(CtxRetirar);
