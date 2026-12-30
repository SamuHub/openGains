import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { imagenCasco } from "./datos";
import { crearLuz, type Luz } from "./luz";
import { casco } from "./taller";

/** Cada cuánto lo cruza un brillo, y lo que tarda en cruzarlo. */
const BRILLO = { cada: 5200, dura: 1300 };

/**
 * El casco de la forja, ya frío: se balancea solo, le cambia la luz y se inclina con el dedo. Mientras se prepara, si el
 * móvil no puede o con movimiento reducido, es la imagen. Solo se dibuja cuando está a la vista.
 */
export function CascoVivo({ rango, tam }: { rango: number; tam: number }) {
  const quieto = !!useReducedMotion();
  const sitio = useRef<HTMLDivElement>(null), imagen = useRef<HTMLImageElement>(null);
  const inclinar = useRef<(x: number, y: number) => void>(() => {});

  useEffect(() => {
    if (quieto) return;
    const caja = sitio.current!, img = imagen.current!;
    let luz: Luz | null = null, lienzo: HTMLCanvasElement | null = null, vivo = true, reloj = 0, t = 0, antes = 0;
    const giro = [0, 0] as [number, number], meta = [0, 0] as [number, number];
    const cuadro = (ahora: number) => {
      if (!luz) return;
      // El tiempo solo corre mientras se ve: al volver sigue por donde iba.
      t += antes ? Math.min(50, ahora - antes) : 0;
      antes = ahora;
      for (const i of [0, 1] as const) giro[i] += (meta[i] - giro[i]) * 0.15;
      const m = Math.min(1, t / 900), b = t % BRILLO.cada;
      const gy = 0.3 * Math.sin(t / 1300) * m + giro[1], gx = 0.08 * Math.sin(t / 1900) * m + giro[0];
      luz.pintar(0, { gx, gy, luz: [-gy * 1.1, gx * 1.1], barrido: b < BRILLO.dura ? -0.35 + (b / BRILLO.dura) * 1.7 : -1, t: t / 1000 });
      reloj = requestAnimationFrame(cuadro);
    };
    const parar = () => { cancelAnimationFrame(reloj); reloj = 0; antes = 0; };
    let aLaVista = false;
    const seguir = () => { if (luz && aLaVista && !reloj) reloj = requestAnimationFrame(cuadro); };
    const vista = new IntersectionObserver(([x]) => { aLaVista = !!x?.isIntersecting; if (aLaVista) seguir(); else parar(); });
    vista.observe(caja);
    inclinar.current = (x, y) => { meta[0] = y; meta[1] = x; };
    void casco(rango).then((pieza) => {
      if (!vivo || !pieza) return;
      lienzo = document.createElement("canvas");
      lienzo.width = lienzo.height = Math.round(tam * Math.min(2, devicePixelRatio || 1));
      luz = crearLuz(lienzo);
      if (!luz) return;
      luz.subir(pieza);
      luz.pintar(0, {});
      caja.append(lienzo);
      img.hidden = true;
      // Si el móvil suelta la tarjeta gráfica, se queda la imagen.
      lienzo.addEventListener("webglcontextlost", () => { parar(); luz = null; lienzo?.remove(); img.hidden = false; });
      seguir();
    });
    return () => { vivo = false; parar(); vista.disconnect(); luz?.cerrar(); lienzo?.remove(); img.hidden = false; };
  }, [rango, tam, quieto]);

  const soltar = () => inclinar.current(0, 0);
  return (
    <div ref={sitio} className="casco-vivo" style={{ width: tam, height: tam }} aria-hidden="true"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        inclinar.current(((e.clientX - r.left) / r.width - 0.5) * 1.1, ((e.clientY - r.top) / r.height - 0.5) * 0.6);
      }}
      onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar}>
      <img ref={imagen} src={imagenCasco(rango)} alt="" draggable={false} />
    </div>
  );
}
