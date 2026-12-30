import { AnimatePresence, motion, type TargetAndTransition, useIsPresent, usePresenceData, useReducedMotion, type Variants } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { type Location, type NavigationType, useLocation, useNavigationType } from "react-router";
import { curva, transicion } from "./movimiento";

/**
 * Transiciones entre pantallas (DESIGN.md §5 y §7):
 * - empuja / vuelve: un detalle entra desde la derecha y la pantalla de debajo se aparta un poco, como en iOS.
 * - sube / baja: entreno, resumen, el cuestionario del plan, Ajustar comida, Buscar y Código suben desde abajo.
 * - fundido: entre pestañas (Inicio, Gym, Comida y Cardio), sin desplazamiento lateral, y al abrir la app.
 *   Historial, Ejercicios, Estadísticas, Entrenar y Perfil son detalles: entran empujando desde su pestaña.
 * - nada: volver con el gesto de borde de Safari (que ya anima por su cuenta).
 *
 * Mientras dura la transición, cada pantalla es una capa fija del tamaño del visor con su scroll congelado:
 * así sus barras fijas (descanso, teclado, botones inferiores) no se descolocan con la transformación.
 * Al terminar, la pantalla vuelve al flujo normal y la ventana recupera su scroll.
 */
export type Paso = "empuja" | "vuelve" | "sube" | "baja" | "fundido" | "nada";

const PESTANAS = new Set(["/", "/gym", "/comida", "/cardio"]);
export const esPantallaCompleta = (ruta: string) => /^\/(entreno|resumen|repaso)\//.test(ruta) || ruta === "/cardio/grabar" || ruta === "/comida/plan" || ruta === "/progreso/completar" || /^\/comida\/(ajustar|buscar|codigo|reutilizar|propios)/.test(ruta);
const profundidad = (ruta: string) => (PESTANAS.has(ruta) ? 0 : ruta.split("/").filter(Boolean).length);

/** Cambiar de persona en el resumen cambia la ruta, pero es la misma pantalla. */
export const clavePantalla = (ruta: string) => (ruta.startsWith("/resumen/") ? "/resumen" : ruta);

export function pasoEntre(desde: string, hasta: string, tipo: NavigationType): Paso {
  if (desde === hasta) return "nada";
  const completaA = esPantallaCompleta(desde), completaB = esPantallaCompleta(hasta);
  if (!completaA && completaB) return "sube";
  if (completaA && !completaB) return "baja";
  if (completaA && completaB) return "fundido";
  // Tocar una pestaña (o volver de una pestaña a otra) no es avanzar ni retroceder.
  if (PESTANAS.has(hasta) && (tipo !== "POP" || PESTANAS.has(desde))) return "fundido";
  const a = profundidad(desde), b = profundidad(hasta);
  if (b !== a) return b > a ? "empuja" : "vuelve";
  return tipo === "POP" ? "vuelve" : "empuja";
}

/** Scroll de cada entrada del historial, para devolverlo al volver atrás. */
const posiciones = new Map<string, number>();

/** Último toque que empezó en el borde de la pantalla sin acabar en un clic: el gesto de volver de Safari. */
let toqueBorde = 0;

export function Pantallas({ children }: { children: (location: Location) => ReactNode }) {
  const loc = useLocation();
  const tipo = useNavigationType();
  const reducir = useReducedMotion();
  const clave = clavePantalla(loc.pathname);
  // Al abrir la app (o al entrar por primera vez con el nombre), la primera pantalla aparece con un fundido.
  const [estado, setEstado] = useState({ clave, ruta: loc.pathname, paso: "fundido" as Paso, y: 0 });

  if (estado.ruta !== loc.pathname) {
    let paso: Paso = estado.clave === clave ? estado.paso : pasoEntre(estado.ruta, loc.pathname, tipo);
    if (estado.clave !== clave && tipo === "POP" && Date.now() - toqueBorde < 1500) paso = "nada";
    else if (reducir && paso !== "nada") paso = "fundido";
    setEstado({ clave, ruta: loc.pathname, paso, y: tipo === "POP" ? (posiciones.get(loc.key) ?? 0) : 0 });
  }

  useEffect(() => {
    history.scrollRestoration = "manual";
    const inicio = (e: TouchEvent) => {
      const x = e.touches[0]?.clientX ?? innerWidth / 2;
      if (x < 24 || x > innerWidth - 24) toqueBorde = Date.now();
    };
    const clic = () => { toqueBorde = 0; };
    window.addEventListener("touchstart", inicio, { passive: true, capture: true });
    window.addEventListener("click", clic, { capture: true });
    return () => {
      window.removeEventListener("touchstart", inicio, { capture: true });
      window.removeEventListener("click", clic, { capture: true });
    };
  }, []);

  return (
    <AnimatePresence custom={estado.paso}>
      <Capa key={estado.clave} entrada={loc.key} paso={estado.paso} y={estado.y}>{children(loc)}</Capa>
    </AnimatePresence>
  );
}

const ENTRADA: Record<Paso, TargetAndTransition> = {
  empuja: { x: "100%" },
  vuelve: { x: "-25%", opacity: 0.6 },
  sube: { y: "100%" },
  baja: { opacity: 0.6 },
  fundido: { opacity: 0, y: 8 },
  nada: {},
};
const SALIDA: Record<Paso, TargetAndTransition> = {
  empuja: { x: "-25%", opacity: 0.6, transition: transicion.pagina },
  vuelve: { x: "100%", transition: transicion.pagina },
  sube: { opacity: 0.6, transition: transicion.pagina },
  baja: { y: "100%", transition: transicion.pagina },
  fundido: { opacity: 0, transition: { duration: 0.12, ease: "linear" } },
  nada: { opacity: 0, transition: { duration: 0 } },
};
const VARIANTES: Variants = {
  entrada: (p: Paso) => ENTRADA[p],
  visible: (p: Paso) => ({
    x: 0, y: 0, opacity: 1,
    transition: p === "fundido" ? { duration: 0.22, ease: curva.salida, delay: 0.04 } : p === "nada" ? { duration: 0 } : transicion.pagina,
  }),
  salida: (p: Paso) => SALIDA[p],
};
/** Qué capa va encima: la que entra, salvo al volver o bajar, donde se retira la de arriba. Las pantallas completas tapan las pestañas (20). */
const capaZ = (p: Paso, entra: boolean) =>
  entra ? (p === "sube" ? 30 : p === "vuelve" || p === "baja" ? 1 : 2) : p === "baja" ? 30 : p === "vuelve" ? 2 : 1;

function Capa({ entrada, paso, y, children }: { entrada: string; paso: Paso; y: number; children: ReactNode }) {
  const presente = useIsPresent();
  const pasoSalida = usePresenceData() as Paso | undefined;
  const p = presente ? paso : (pasoSalida ?? paso);
  const ref = useRef<HTMLDivElement>(null);
  const [quieta, setQuieta] = useState(paso === "nada");
  // Al empezar a salir se congela el scroll que tenía (la ventana se queda sin contenido en cuanto la capa pasa a fija).
  const ySalida = useRef<number | null>(null);
  if (!presente && ySalida.current === null) ySalida.current = quieta ? window.scrollY : (ref.current?.scrollTop ?? 0);
  const fija = !presente || !quieta;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!fija || !el) return;
    const objetivo = presente ? y : (ySalida.current ?? 0);
    el.scrollTop = objetivo;
    if (!presente || !objetivo) return;
    // Los datos llegan después del primer pintado: se reaplica el scroll mientras la pantalla crece.
    const ro = new ResizeObserver(() => { el.scrollTop = objetivo; });
    for (const hijo of el.children) ro.observe(hijo);
    return () => ro.disconnect();
  }, [fija, presente, y]);

  useLayoutEffect(() => {
    if (quieta && presente) restaurarScroll(y);
  }, [quieta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Por si la animación se interrumpe sin avisar.
  useEffect(() => {
    if (quieta || !presente) return;
    const t = setTimeout(() => setQuieta(true), 900);
    return () => clearTimeout(t);
  }, [quieta, presente]);

  useLayoutEffect(() => {
    if (!presente && ySalida.current !== null) posiciones.set(entrada, ySalida.current);
  }, [presente]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!quieta || !presente) return;
    // Al empezar a salir, la ventana pierde el contenido y su scroll cae a 0: eso ya no se guarda.
    const guardar = () => { if (ySalida.current === null) posiciones.set(entrada, window.scrollY); };
    guardar();
    window.addEventListener("scroll", guardar, { passive: true });
    return () => window.removeEventListener("scroll", guardar);
  }, [quieta, presente, entrada]);

  // Sombra en el borde de la capa que se mueve por encima: el izquierdo al entrar de lado, el superior al subir.
  const sombra = (presente && p === "empuja") || (!presente && p === "vuelve") ? " capa-sombra"
    : (presente && p === "sube") || (!presente && p === "baja") ? " capa-sombra-arriba" : "";
  return (
    <motion.div ref={ref} className={`capa${fija ? ` capa-fija${sombra}` : ""}`}
      style={{ zIndex: fija ? capaZ(p, presente) : undefined }}
      custom={paso} variants={VARIANTES} initial="entrada" animate="visible" exit="salida"
      onAnimationComplete={(d) => { if (d === "visible") setQuieta(true); }}>
      {children}
    </motion.div>
  );
}

/** Devuelve la ventana a `y`; si la pantalla aún no mide tanto (datos cargando), lo reintenta un momento. */
function restaurarScroll(y: number) {
  window.scrollTo(0, y);
  if (!y || window.scrollY >= y - 1) return;
  const fin = Date.now() + 600;
  const intento = () => {
    window.scrollTo(0, y);
    if (window.scrollY < y - 1 && Date.now() < fin) requestAnimationFrame(intento);
  };
  requestAnimationFrame(intento);
}
