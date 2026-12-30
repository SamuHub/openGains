/**
 * Fondo de las hojas inferiores (DESIGN.md §7): mientras hay una abierta, la app queda quieta (sin scroll)
 * y se encoge y redondea detrás, como la pila de hojas de iOS.
 *
 * Para encoger #root sin que las piezas fijas (pestañas, botones flotantes) salten, primero se fija #root al
 * tamaño del visor con su scroll como margen negativo; así su transformación no cambia dónde quedan.
 */
let abiertas = 0;
let scroll = 0;
let liberar: ReturnType<typeof setTimeout> | undefined;
const DURACION = 380;

export function encogerFondo(): () => void {
  const html = document.documentElement;
  const raiz = document.getElementById("root");
  if (!raiz) return () => {};
  if (abiertas++ === 0) {
    if (liberar) { clearTimeout(liberar); liberar = undefined; }
    else {
      scroll = window.scrollY;
      raiz.style.setProperty("--desplazamiento", `${-scroll}px`);
      html.classList.add("fondo-fijo");
    }
    // Un fotograma con #root ya fijo antes de encoger, para que la transición arranque desde su sitio.
    requestAnimationFrame(() => { if (abiertas > 0) html.classList.add("fondo-encogido"); });
  }
  let hecho = false;
  return () => {
    if (hecho) return;
    hecho = true;
    if (--abiertas > 0) return;
    html.classList.remove("fondo-encogido");
    liberar = setTimeout(() => {
      liberar = undefined;
      html.classList.remove("fondo-fijo");
      raiz.style.removeProperty("--desplazamiento");
      window.scrollTo(0, scroll);
    }, DURACION);
  };
}
