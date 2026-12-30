import type { Taxonomia } from "@opengains/core";
import { BACK_MUSCLES, FRONT_MUSCLES } from "body-muscles";
import { memo, useId } from "react";

// Trazados de body-muscles 1.0.0 (Apache-2.0, © 2024 Ivan Vulović), pintados con nuestras rampas.
const NEUTRAS = new Set(["head", "face", "head-back", "hand", "hand-back", "foot", "foot-back", "knee", "knee-back", "elbow"]);
const base = (id: string) => id.replace(/-(left|right)$/, "");

/** Nivel 0–5 por región a partir de valores por músculo canónico (p. ej. series efectivas). */
export function nivelesPorRegion(valores: Record<string, number>, tax: Taxonomia, maximo: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [m, v] of Object.entries(valores)) {
    if (v <= 0) continue;
    const n = Math.max(1, Math.min(5, Math.ceil((v / maximo) * 5)));
    for (const r of tax.musculos[m]?.regiones ?? []) out[r] = Math.max(out[r] ?? 0, n);
  }
  return out;
}

/** Región del mapa → músculos canónicos que la pintan. */
export function musculosDeRegion(region: string, tax: Taxonomia): string[] {
  return Object.entries(tax.musculos).filter(([, m]) => m.regiones.includes(region)).map(([id]) => id);
}

/** Región → 2 si un deporte la trabaja como principal y 1 si como secundaria. */
export function regionesDeDeportes(musculos: Record<string, { principal: boolean }>, tax: Taxonomia): Record<string, 1 | 2> {
  const out: Record<string, 1 | 2> = {};
  for (const [m, x] of Object.entries(musculos)) {
    for (const r of tax.musculos[m]?.regiones ?? []) out[r] = x.principal || out[r] === 2 ? 2 : 1;
  }
  return out;
}

export const Cuerpo = memo(function Cuerpo({ niveles = {}, secundarios = {}, deporte, ancho = 150, vistas = ["front", "back"], rampa = "fuerza", etiqueta, onRegion, seleccion }: {
  niveles?: Record<string, number>; secundarios?: Record<string, number>;
  /** Regiones trabajadas por deportes (no por el gym): se rayan encima del color del gym para que se distingan. */
  deporte?: Record<string, 1 | 2>;
  ancho?: number; vistas?: ("front" | "back")[]; rampa?: "fuerza" | "mov"; etiqueta: string;
  /** Toque en una región (la lista de músculos ofrece lo mismo con teclado y lector). */
  onRegion?: (region: string) => void; seleccion?: Set<string>;
}) {
  const tokenRampa = rampa === "fuerza" ? "--rampa" : "--gris";
  const id = `rayado${useId().replace(/[^\w-]/g, "")}`;
  return (
    <div className="cuerpo" role="img" aria-label={etiqueta}>
      {vistas.map((v) => (
        <svg key={v} viewBox={v === "front" ? "0 0 35 93" : "37 0 35 93"} width={ancho} height={Math.round((ancho * 93) / 35)} aria-hidden="true">
          {deporte && <Rayado id={`${id}${v}`} />}
          {(v === "front" ? FRONT_MUSCLES : BACK_MUSCLES).map((m) => {
            const b = base(m.id), n = niveles[b] ?? 0, s = secundarios[b] ?? 0, sel = seleccion?.has(b);
            const nivel = n || s;
            const fill = NEUTRAS.has(b) ? "var(--cuerpo-neutro, var(--tarjeta))"
              : nivel ? `var(${tokenRampa}-${nivel})` : "var(--cuerpo-vacio, var(--rampa-0))";
            return <path key={m.id} d={m.path} fill={fill} stroke={sel ? "var(--tinta)" : "var(--cuerpo-contorno, var(--fondo))"}
              strokeWidth={sel ? 0.6 : "var(--cuerpo-grosor, 0.15)"} strokeLinejoin="round"
              onClick={onRegion && !NEUTRAS.has(b) ? () => onRegion(b) : undefined} style={onRegion && !NEUTRAS.has(b) ? { cursor: "pointer" } : undefined} />;
          })}
          {deporte && (v === "front" ? FRONT_MUSCLES : BACK_MUSCLES).map((m) => {
            const d = deporte[base(m.id)];
            return d ? <path key={`d${m.id}`} d={m.path} fill={`url(#${id}${v}${d})`} pointerEvents="none" /> : null;
          })}
        </svg>
      ))}
    </div>
  );
});

/** Rayado diagonal en tinta: denso para lo principal (2) y abierto para lo secundario (1). */
export function Rayado({ id }: { id: string }) {
  return (
    <defs>
      {([[2, 1.1, 0.45], [1, 2, 0.3]] as const).map(([n, paso, grosor]) => (
        <pattern key={n} id={`${id}${n}`} patternUnits="userSpaceOnUse" width={paso} height={paso} patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2={paso} stroke="var(--tinta)" strokeWidth={grosor} />
        </pattern>
      ))}
    </defs>
  );
}
