import { ligaDe, LIGAS, nombreRango, RANGO_MAXIMO } from "@opengains/core";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { vibrar } from "../../lib/dispositivo";
import { transicion } from "../../ui/movimiento";
import { COLORES, FRIA, LAMBDA } from "./colores";
import { imagenCasco } from "./datos";
import { crearLuz, type Luz, type Pose } from "./luz";
import { casco } from "./taller";

export interface DatosAscenso {
  de: number; a: number;
  /** «Press de banca, 62,5 kg × 8». */
  marca: string;
  /** «Te faltan 2,5 kg para Oro II». */
  falta: string | null;
}

const TAU = Math.PI * 2;
const lim = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sale = (x: number) => 1 - (1 - lim(x)) ** 4;
const entra = (x: number) => lim(x) ** 2.2;
const azar = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Si el taller tarda más, la forja sigue con las imágenes. */
const PACIENCIA = 5000;
/** Lo que dura la forja después del último golpe, hasta que queda quieta. */
const COLA = 2600;

/**
 * La forja: el casco de la liga que dejas se pone al rojo, un golpe lo rompe y sale el nuevo, que se enfría girando.
 * Diamante se forja en frío y Espartano necesita tres golpes. Todo sale de un solo reloj (`cuadro`), así que tocar para
 * adelantarla no descuadra nada. Con movimiento reducido se ve directamente el final.
 */
export function Ascenso({ de, a, marca, falta, vibracion, onCerrar }: DatosAscenso & { vibracion: boolean; onCerrar: () => void }) {
  const quieto = !!useReducedMotion(), id = useId();
  const capa = useRef<HTMLDivElement>(null), mundo = useRef<HTMLDivElement>(null), fx = useRef<HTMLCanvasElement>(null), sitio = useRef<HTMLDivElement>(null);
  const imagen = useRef<HTMLImageElement>(null), destello = useRef<HTMLDivElement>(null), titulo = useRef<HTMLHeadingElement>(null);
  const linea = useRef<HTMLParagraphElement>(null), sub = useRef<HTMLParagraphElement>(null), seguir = useRef<HTMLButtonElement>(null);
  const adelantar = useRef(() => {}), inclinar = useRef<(x: number, y: number) => void>(() => {});
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  const k = ligaDe(a), { tinta, luz: color } = COLORES[k]!;

  useEffect(() => {
    const volver = document.activeElement as HTMLElement | null;
    capa.current!.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar.current(); };
    window.addEventListener("keydown", tecla);
    return () => { window.removeEventListener("keydown", tecla); volver?.focus?.({ preventScroll: true }); };
  }, []);

  useEffect(() => {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1), lado = Math.min(W * 0.98, H * 0.52, 460), cx = W / 2, cy = H * 0.36;
    const lienzo = fx.current!, x = lienzo.getContext("2d")!, t1 = titulo.current!, caja = sitio.current!, img = imagen.current!, boton = seguir.current!;
    lienzo.width = W * dpr;
    lienzo.height = H * dpr;
    Object.assign(caja.style, { width: `${lado}px`, height: `${lado}px`, margin: `${-lado / 2}px` });
    t1.style.fontSize = "100px";
    t1.style.fontSize = `${Math.min(150, (100 * Math.min(W - 36, 540)) / t1.offsetWidth)}px`;

    const golpes = a === RANGO_MAXIMO ? [850, 1250, 1750] : [900], T = golpes.at(-1)!, final = T + COLA, frio = k === FRIA;
    const R = (i: number, s: number) => azar(i + s * 13.7, s * 3.1 + k);
    const chispas = golpes.flatMap((g, j) => Array.from({ length: Math.round((50 + k * 16) * (g === T ? 1 : 0.45)) }, (_, i) => {
      const ang = R(i, j + 1) * TAU, v = (0.35 + R(i, j + 4) ** 2 * 1.5) * H * 0.95;
      return { g, ang, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - H * 0.25, vida: 420 + R(i, j + 7) * 900, w: 1 + R(i, j + 9) * 2.4 };
    }));
    const ascuas = k > 2 ? Array.from({ length: k === 6 ? 46 : 20 }, (_, i) => ({ x: R(i, 20) * W, f: R(i, 21), v: 0.05 + R(i, 22) * 0.09, s: 1 + R(i, 23) * 2, o: R(i, 24) * TAU })) : [];
    let luz: Luz | null = null, viejo = 0, nuevo = 0;
    const giro = [0, 0] as [number, number], meta = [0, 0] as [number, number];

    /** El casco: con luz de verdad o, si no se puede, con las imágenes. */
    const pintar = (esNuevo: boolean, pose: Pose) => {
      if (luz) { luz.pintar(esNuevo ? nuevo : viejo, pose); return; }
      const src = imagenCasco(esNuevo ? a : de), c = pose.calor ?? 0;
      if (!img.src.endsWith(src)) img.src = src;
      img.style.transform = `scale(${pose.escala ?? 1})`;
      img.style.filter = c > 0.01 ? `brightness(${(1 + c * 1.6).toFixed(2)}) saturate(${(1 + c * 0.6).toFixed(2)})` : "";
    };

    const cuadro = (t: number) => {
      const e = t - T;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      let sx = 0, sy = 0, fl = 0;
      for (const g of golpes) if (t > g) {
        const q = t - g, fuerza = (g === T ? 11 : 6.6) * Math.exp(-q / 85);
        sx += fuerza * Math.sin(q * 0.11);
        sy += fuerza * Math.cos(q * 0.14);
        fl = Math.max(fl, (g === T ? 0.95 : 0.4) * Math.exp(-q / 95));
      }
      mundo.current!.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
      destello.current!.style.opacity = fl.toFixed(3);
      // Resplandor detrás del casco
      const p = e < 0 ? entra(t / T) * 0.35 : 0.3 + 0.45 * Math.exp(-e / 500), r = x.createRadialGradient(cx, cy, 0, cx, cy, lado * 1.05);
      r.addColorStop(0, color + Math.round(p * 255).toString(16).padStart(2, "0"));
      r.addColorStop(1, `${color}00`);
      x.fillStyle = r;
      x.fillRect(0, 0, W, H);
      // Ondas con la forma de la lambda
      x.strokeStyle = color;
      for (const g of golpes) for (let i = 0; i < (g === T ? 4 : 1); i++) {
        const q = (t - g - i * 85) / 1150;
        if (q <= 0 || q >= 1) continue;
        const s = lado * (0.42 + sale(q) * 2.1);
        x.globalAlpha = (1 - q) ** 1.6 * (0.75 - i * 0.14);
        x.lineWidth = (1 - q) * 13 + 1;
        x.beginPath();
        LAMBDA.forEach(([m, n], j) => (j ? x.lineTo(cx + m * s, cy + n * s) : x.moveTo(cx + m * s, cy + n * s)));
        x.closePath();
        x.stroke();
      }
      x.globalCompositeOperation = "lighter";
      x.lineCap = "round";
      for (const c of chispas) {
        const q = t - c.g;
        if (q < 0 || q > c.vida) continue;
        const en = (s: number): [number, number] => [cx + c.vx * s * (1 - 0.34 * s) + Math.cos(c.ang) * lado * 0.2, cy + c.vy * s * (1 - 0.3 * s) + H * 0.95 * s * s + Math.sin(c.ang) * lado * 0.2];
        const s = q / 1000, z = 1 - q / c.vida;
        x.globalAlpha = z;
        x.strokeStyle = q < 160 ? "#FFF3DC" : frio ? "#8FD0FF" : color;
        x.lineWidth = c.w * (0.5 + z);
        x.beginPath();
        x.moveTo(...en(Math.max(0, s - 0.028)));
        x.lineTo(...en(s));
        x.stroke();
      }
      // Ascuas que suben, de Oro en adelante
      x.fillStyle = color;
      if (e > 0) for (const c of ascuas) {
        const y = (((c.f - (e / 1000) * c.v) % 1) + 1) % 1 * H;
        x.globalAlpha = lim(e / 900) * 0.75 * lim((y / H) * 1.4) * (0.55 + 0.45 * Math.sin(e / 260 + c.o));
        x.beginPath();
        x.arc(c.x + Math.sin(e / 900 + c.o) * 14, y, c.s, 0, TAU);
        x.fill();
      }
      x.globalCompositeOperation = "source-over";
      x.globalAlpha = 1;

      if (e < 0) {
        const c = entra((t - 150) / (golpes[0]! - 150)), tiembla = t < golpes[0]! ? c * 4 : 5;
        pintar(false, { calor: lim(c * 1.25, 0, 1.25), frio, escala: lim(0.86 + sale(t / 420) * 0.08 - c * 0.05), gy: Math.sin(t * 0.09) * tiembla * 0.006, gx: Math.cos(t * 0.11) * tiembla * 0.006, t: t / 1000 });
      } else {
        for (const i of [0, 1] as const) giro[i] += (meta[i] - giro[i]) * 0.15;
        const m = quieto ? 0 : lim(e / COLA);
        const gy = -1.05 * Math.exp(-e / 330) * Math.cos(e / 300) + 0.24 * Math.sin(e / 1500) * m + giro[1], gx = 0.3 * Math.exp(-e / 300) + 0.08 * Math.cos(e / 1900) * m + giro[0];
        pintar(true, { calor: 1.35 * (1 - sale((e - 60) / 1700)) ** 1.5, gx, gy, luz: [-gy * 1.1, gx * 1.1], escala: lim(0.94 + 0.055 * Math.exp(-e / 130) * Math.cos(e / 60)), barrido: e > 1150 && e < 2250 ? -0.35 + ((e - 1150) / 1100) * 2 : -1, t: e / 1000 });
      }
      caja.style.transform = `scale(${(e < 0 ? 1 : 1 + 0.42 * Math.exp(-e / 75)).toFixed(3)})`;
      t1.style.opacity = String(lim((e - 70) / 120));
      t1.style.transform = `scale(${(1.7 - 0.7 * sale((e - 70) / 340)).toFixed(3)})`;
      for (const [n, espera] of [[linea.current!, 430], [sub.current!, 560], [boton, 820]] as const) {
        const q = sale((e - espera) / 380);
        n.style.opacity = String(q);
        n.style.transform = `translateY(${((1 - q) * 14).toFixed(1)}px)`;
        n.style.visibility = q > 0 ? "visible" : "hidden";
      }
      if (e > 820 && document.activeElement === capa.current) boton.focus({ preventScroll: true });
    };

    if (quieto) {
      cuadro(final);
      destello.current!.style.opacity = "0";
      return;
    }
    let vivo = true, reloj = 0, inicio = 0, dados = 0;
    pintar(false, { escala: 0.86 });
    const bucle = () => {
      const t = performance.now() - inicio;
      while (dados < golpes.length && t >= golpes[dados]!) { if (vibracion) vibrar(golpes[dados] === T ? 90 : 35); dados++; }
      cuadro(t);
      reloj = requestAnimationFrame(bucle);
    };
    adelantar.current = () => { if (inicio) inicio -= Math.max(0, T - (performance.now() - inicio)); };
    inclinar.current = (px, py) => { meta[0] = py; meta[1] = px; };
    let espera = 0;
    const tope = new Promise<null>((r) => { espera = window.setTimeout(() => r(null), PACIENCIA); });
    void Promise.race([Promise.all([casco(de), casco(a)]), tope]).then((piezas) => {
      if (!vivo) return;
      if (piezas?.[0] && piezas[1]) {
        const c = document.createElement("canvas");
        c.width = c.height = Math.round(lado * dpr);
        luz = crearLuz(c);
        if (luz) {
          viejo = luz.subir(piezas[0]);
          nuevo = luz.subir(piezas[1]);
          luz.pintar(viejo, { escala: 0.86 });
          caja.append(c);
          img.hidden = true;
          // Si el móvil suelta la tarjeta gráfica a mitad, se sigue con la imagen.
          c.addEventListener("webglcontextlost", () => { luz = null; c.remove(); img.hidden = false; });
        }
      }
      inicio = performance.now();
      bucle();
    });
    return () => { vivo = false; clearTimeout(espera); cancelAnimationFrame(reloj); luz?.cerrar(); };
    // Los datos de un ascenso no cambian mientras está abierto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <motion.div ref={capa} className="ascenso" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} tabIndex={-1}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transicion.rapida}
      onClick={() => adelantar.current()}
      onPointerMove={(e) => { if (e.buttons || e.pointerType === "mouse") inclinar.current((e.clientX / innerWidth - 0.5) * 0.9, (e.clientY / innerHeight - 0.36) * 0.5); }}
      onPointerUp={() => inclinar.current(0, 0)} onPointerCancel={() => inclinar.current(0, 0)}>
      <div ref={mundo} className="ascenso-mundo">
        <canvas ref={fx} aria-hidden="true" />
        <div ref={sitio} className="ascenso-casco"><img ref={imagen} src={imagenCasco(quieto ? a : de)} alt="" draggable={false} /></div>
        <div className="ascenso-texto">
          <h2 ref={titulo} id={`${id}-t`} style={{ color: tinta }}>{LIGAS[k]}</h2>
          <div id={`${id}-d`}>
            <p ref={linea}>{marca}</p>
            <p ref={sub} className="ascenso-falta">{a === RANGO_MAXIMO ? "No hay liga más alta" : [nombreRango(a), falta].filter(Boolean).join(". ")}</p>
          </div>
        </div>
      </div>
      <div ref={destello} className="ascenso-destello" aria-hidden="true" style={{ background: `radial-gradient(circle at 50% 36%, #fff, ${color} 45%, transparent 90%)` }} />
      <button ref={seguir} className="btn" onClick={(e) => { e.stopPropagation(); onCerrar(); }}>Seguir</button>
    </motion.div>,
    document.body,
  );
}
