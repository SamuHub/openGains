import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { curva } from "./movimiento";

const CAMBIO = { duration: 0.35, ease: curva.salida };

export interface Punto { x: number; y: number }

/** Marcas «limpias» para el eje Y: 1, 2, 2,5 o 5 × 10ⁿ. */
function marcas(min: number, max: number, n = 4): number[] {
  if (min === max) { const margen = Math.abs(min) * 0.1 || 1; min -= margen; max += margen; }
  const bruto = (max - min) / n;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto)!;
  const ini = Math.floor(min / paso) * paso;
  const out: number[] = [];
  for (let v = ini; v <= max + paso * 0.5; v += paso) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/**
 * Gráfica de una serie (sin leyenda: el título dice qué se pinta). Línea de 2 px, área al 10 %,
 * punto final con anillo, valor en el extremo, cruceta y tooltip al tocar o con las flechas del teclado.
 * La línea se dibuja al aparecer; si cambian los datos con el mismo número de puntos, se transforma en la nueva,
 * y si cambia el número de puntos, se vuelve a dibujar. Con `conPuntos`, cada valor lleva su punto mientras quepan.
 */
export function GraficaLinea({ puntos, etiqueta, fmtY, fmtX, fmtXLargo, alto = 200, conPuntos = false, seleccion }: {
  puntos: Punto[]; etiqueta: string; fmtY: (n: number) => string; fmtX: (t: number) => string; fmtXLargo: (t: number) => string; alto?: number; conPuntos?: boolean;
  seleccion?: { indice: number | null; cambiar: (i: number | null) => void };
}) {
  const caja = useRef<HTMLDivElement>(null);
  // Se mide antes de pintar: así la línea se dibuja ya con su ancho real.
  const [ancho, setAncho] = useState(0);
  const reducir = useReducedMotion();
  const [interno, setInterno] = useState<number | null>(null);
  const activo = seleccion ? seleccion.indice : interno;
  const setActivo = seleccion?.cambiar ?? setInterno;
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    setAncho(Math.round(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const m = { arriba: 16, derecha: 56, abajo: 26, izquierda: 44 };
  const g = useMemo(() => {
    const ys = puntos.map((p) => p.y), xs = puntos.map((p) => p.x);
    const ticks = marcas(Math.min(...ys), Math.max(...ys));
    const y0 = ticks[0]!, y1 = ticks.at(-1)!;
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const w = ancho - m.izquierda - m.derecha, h = alto - m.arriba - m.abajo;
    const sx = (x: number) => m.izquierda + (x1 === x0 ? w / 2 : ((x - x0) / (x1 - x0)) * w);
    const sy = (y: number) => m.arriba + h - ((y - y0) / (y1 - y0 || 1)) * h;
    const linea = puntos.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("");
    const area = `${linea}L${sx(x1).toFixed(1)},${m.arriba + h}L${sx(x0).toFixed(1)},${m.arriba + h}Z`;
    const nx = Math.min(4, puntos.length);
    const xTicks = nx < 2 ? [x0] : Array.from({ length: nx }, (_, i) => x0 + ((x1 - x0) * i) / (nx - 1));
    return { ticks, sx, sy, linea, area, xTicks, h, w };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puntos, ancho, alto]);

  const cercano = (clientX: number) => {
    const r = caja.current!.getBoundingClientRect();
    const x = clientX - r.left;
    let mejor = 0;
    puntos.forEach((p, i) => { if (Math.abs(g.sx(p.x) - x) < Math.abs(g.sx(puntos[mejor]!.x) - x)) mejor = i; });
    setActivo(mejor);
  };
  const ultimo = puntos.at(-1)!;
  const act = activo == null ? null : puntos[activo]!;
  if (ancho < 160) return <div className="grafica" ref={caja} style={{ height: alto }} />;

  return (
    <div className="grafica" ref={caja}>
      <svg width={ancho} height={alto} role="img" aria-label={`${etiqueta}: de ${fmtY(puntos[0]!.y)} a ${fmtY(ultimo.y)}`}>
        {g.ticks.map((t) => (
          <g key={t}>
            <line x1={m.izquierda} x2={ancho - m.derecha} y1={g.sy(t)} y2={g.sy(t)} className="g-rejilla" />
            <text x={m.izquierda - 8} y={g.sy(t)} className="g-eje" textAnchor="end" dominantBaseline="middle">{fmtY(t)}</text>
          </g>
        ))}
        {g.xTicks.map((t, i) => (
          <text key={i} x={g.sx(t)} y={alto - 6} className="g-eje" textAnchor={i === 0 ? "start" : i === g.xTicks.length - 1 ? "end" : "middle"}>{fmtX(t)}</text>
        ))}
        {puntos.length > 1 && (
          <motion.path key={`a${puntos.length}`} className="g-area" initial={reducir ? false : { d: g.area, opacity: 0 }} animate={{ d: g.area, opacity: 1 }}
            transition={{ d: CAMBIO, opacity: { duration: 0.4, delay: 0.3 } }} />
        )}
        {puntos.length > 1 && (
          <motion.path key={`l${puntos.length}`} className="g-linea" initial={reducir ? false : { d: g.linea, pathLength: 0 }} animate={{ d: g.linea, pathLength: 1 }}
            transition={{ d: CAMBIO, pathLength: { duration: 0.7, ease: curva.enMedio } }} />
        )}
        {conPuntos && g.w / puntos.length >= 6 && (
          <motion.g key={`p${etiqueta}${puntos.length}`} className="g-medidas" initial={reducir ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: 0.6 }}>
            {puntos.slice(0, -1).map((p) => <circle key={p.x} cx={g.sx(p.x)} cy={g.sy(p.y)} r={3} />)}
          </motion.g>
        )}
        <motion.circle r={5} className="g-punto" initial={reducir ? false : { cx: g.sx(ultimo.x), cy: g.sy(ultimo.y), opacity: 0 }}
          animate={{ cx: g.sx(ultimo.x), cy: g.sy(ultimo.y), opacity: 1 }} transition={{ default: CAMBIO, opacity: { duration: 0.2, delay: 0.6 } }} />
        <motion.text className="g-valor" dominantBaseline="middle" initial={reducir ? false : { attrX: g.sx(ultimo.x) + 10, attrY: g.sy(ultimo.y), opacity: 0 }}
          animate={{ attrX: g.sx(ultimo.x) + 10, attrY: g.sy(ultimo.y), opacity: 1 }} transition={{ default: CAMBIO, opacity: { duration: 0.2, delay: 0.6 } }}>{fmtY(ultimo.y)}</motion.text>
        {act && (
          <g>
            <line x1={g.sx(act.x)} x2={g.sx(act.x)} y1={m.arriba} y2={m.arriba + g.h} className="g-cruz" />
            <circle cx={g.sx(act.x)} cy={g.sy(act.y)} r={5} className="g-punto" />
          </g>
        )}
        <rect x={m.izquierda - 12} y={0} width={g.w + 24} height={alto} fill="transparent" tabIndex={0}
          aria-label={`${etiqueta}. Usa las flechas para recorrer los valores`}
          onPointerDown={(e) => cercano(e.clientX)} onPointerMove={(e) => cercano(e.clientX)} onPointerLeave={() => setActivo(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setActivo(Math.min(puntos.length - 1, (activo ?? -1) + 1));
            else if (e.key === "ArrowLeft") setActivo(Math.max(0, (activo ?? puntos.length) - 1));
            else if (e.key === "Escape") setActivo(null);
            else return;
            e.preventDefault();
          }}
          onBlur={() => setActivo(null)} style={{ touchAction: "pan-y", outline: "none" }} />
      </svg>
      {act && (
        <div className="g-tooltip" role="status" style={{ left: Math.min(Math.max(g.sx(act.x), 70), ancho - 70) }}>
          <b className="num">{fmtY(act.y)}</b><span>{fmtXLargo(act.x)}</span>
        </div>
      )}
    </div>
  );
}
