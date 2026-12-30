import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { curva } from "./movimiento";

export interface BarraGrafica {
  /** Clave del eje X (un día AAAA-MM-DD). */
  x: string;
  /** null: sin datos (no se pinta, no es cero). */
  y: number | null;
  /** Referencia de esa barra (el objetivo), dibujada como línea discontinua. */
  ref: number | null;
  /** Clase de la barra según su estado. */
  clase?: string;
}

/** Marcas limpias desde cero: 1, 2, 2,5 o 5 × 10ⁿ. */
function marcas(max: number, n = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const bruto = max / n;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto)!;
  return Array.from({ length: Math.ceil(max / paso) + 1 }, (_, i) => i * paso);
}

/**
 * Barras desde cero con la referencia de cada una (escalonada, discontinua). Sin leyenda: el título dice qué se pinta.
 * Las barras crecen al aparecer (sin movimiento reducido); cruceta y tooltip al tocar o con las flechas.
 */
export function GraficaBarras({ barras, etiqueta, fmtY, fmtX, detalle, alto = 200 }: {
  barras: BarraGrafica[]; etiqueta: string; fmtY: (n: number) => string; fmtX: (x: string, i: number, n: number) => string | null;
  /** Texto del tooltip: fecha y comparación con la referencia. */
  detalle: (b: BarraGrafica) => string; alto?: number;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  const reducir = useReducedMotion();
  const [activo, setActivo] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    setAncho(Math.round(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const m = { arriba: 12, derecha: 8, abajo: 26, izquierda: 44 };
  const g = useMemo(() => {
    const max = Math.max(0, ...barras.map((b) => Math.max(b.y ?? 0, b.ref ?? 0)));
    const ticks = marcas(max * 1.05);
    const tope = ticks.at(-1)!;
    const w = Math.max(0, ancho - m.izquierda - m.derecha), h = alto - m.arriba - m.abajo;
    const paso = barras.length ? w / barras.length : w;
    const grueso = Math.max(2, Math.min(28, paso * 0.68));
    const cx = (i: number) => m.izquierda + paso * (i + 0.5);
    const sy = (v: number) => m.arriba + h - (v / tope) * h;
    // Referencia escalonada: un tramo por barra con objetivo, unidos si son seguidos.
    let ref = "";
    barras.forEach((b, i) => {
      if (b.ref == null) return;
      const x0 = m.izquierda + paso * i, x1 = x0 + paso, y = sy(b.ref);
      ref += `${i > 0 && barras[i - 1]!.ref != null ? "L" : "M"}${x0.toFixed(1)},${y.toFixed(1)}H${x1.toFixed(1)}`;
    });
    return { ticks, cx, sy, grueso, h, w, paso, ref };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barras, ancho, alto]);

  const cercano = (clientX: number) => {
    const r = caja.current!.getBoundingClientRect();
    const i = Math.floor((clientX - r.left - m.izquierda) / g.paso);
    setActivo(Math.max(0, Math.min(barras.length - 1, i)));
  };
  const act = activo == null ? null : barras[activo]!;
  if (ancho < 160) return <div className="grafica" ref={caja} style={{ height: alto }} />;
  const base = m.arriba + g.h;
  const conDatos = barras.filter((b) => b.y != null).length;

  return (
    <div className="grafica" ref={caja}>
      <svg width={ancho} height={alto} role="img" aria-label={`${etiqueta}: ${conDatos} de ${barras.length} con datos`}>
        {g.ticks.map((t) => (
          <g key={t}>
            <line x1={m.izquierda} x2={ancho - m.derecha} y1={g.sy(t)} y2={g.sy(t)} className="g-rejilla" />
            <text x={m.izquierda - 8} y={g.sy(t)} className="g-eje" textAnchor="end" dominantBaseline="middle">{fmtY(t)}</text>
          </g>
        ))}
        {barras.map((b, i) => {
          const t = fmtX(b.x, i, barras.length);
          return t ? <text key={`x${b.x}`} x={g.cx(i)} y={alto - 6} className="g-eje" textAnchor="middle">{t}</text> : null;
        })}
        {barras.map((b, i) => b.y == null ? null : (
          <motion.rect key={b.x} className={`g-barra ${b.clase ?? ""}${activo === i ? " activa" : ""}`} rx={Math.min(4, g.grueso / 3)}
            x={g.cx(i) - g.grueso / 2} width={g.grueso} y={g.sy(b.y)} height={Math.max(1, base - g.sy(b.y))}
            style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
            initial={reducir ? false : { scaleY: 0 }} animate={{ scaleY: 1 }}
            transition={{ duration: 0.5, ease: curva.salida, delay: reducir ? 0 : Math.min(0.3, i * 0.012) }} />
        ))}
        {g.ref && <path d={g.ref} className="g-ref" />}
        {act && <line x1={g.cx(activo!)} x2={g.cx(activo!)} y1={m.arriba} y2={base} className="g-cruz" />}
        <rect x={m.izquierda} y={0} width={g.w} height={alto} fill="transparent" tabIndex={0}
          aria-label={`${etiqueta}. Usa las flechas para recorrer los valores`}
          onPointerDown={(e) => cercano(e.clientX)} onPointerMove={(e) => cercano(e.clientX)} onPointerLeave={() => setActivo(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setActivo((a) => Math.min(barras.length - 1, (a ?? -1) + 1));
            else if (e.key === "ArrowLeft") setActivo((a) => Math.max(0, (a ?? barras.length) - 1));
            else if (e.key === "Escape") setActivo(null);
            else return;
            e.preventDefault();
          }}
          onBlur={() => setActivo(null)} style={{ touchAction: "pan-y", outline: "none" }} />
      </svg>
      {act && (
        <div className="g-tooltip" role="status" style={{ left: Math.min(Math.max(g.cx(activo!), 80), ancho - 80) }}>
          <b className="num">{act.y == null ? "Sin registro" : fmtY(act.y)}</b><span>{detalle(act)}</span>
        </div>
      )}
    </div>
  );
}
