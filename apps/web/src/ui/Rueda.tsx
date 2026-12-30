import { useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef } from "react";

const PX = 8; // separación entre marcas

/**
 * Rueda horizontal de valores enteros: una regla que se desliza con el dedo, con su inercia nativa, bajo
 * una aguja roja fija en el centro. Una marca por unidad y un número cada 10. El valor sigue al scroll; cuando
 * cambia desde fuera (el teclado), la regla se coloca sin avisar de vuelta. Al parar, se ajusta a la marca.
 */
export function Rueda({ valor, onCambiar, etiqueta, unidad = "", min = 0, max: maxMinimo = 1000 }: {
  valor: number; onCambiar: (v: number) => void; etiqueta: string; unidad?: string; min?: number; max?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reducir = useReducedMotion();
  // Siempre queda sitio por delante del valor actual; la regla crece de 500 en 500.
  const max = Math.max(maxMinimo, Math.ceil((valor + 500) / 500) * 500);
  const ultimo = useRef(Math.round(valor));
  const parada = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Coloca la regla en el valor que llega de fuera (al abrir y al teclear).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    ultimo.current = Math.round(valor);
    const x = (valor - min) * PX;
    if (Math.abs(el.scrollLeft - x) >= PX / 2) el.scrollLeft = x;
  }, [valor, min]);

  useEffect(() => () => clearTimeout(parada.current), []);

  const alMover = () => {
    const el = ref.current;
    if (!el) return;
    const v = Math.min(max, Math.max(min, Math.round(el.scrollLeft / PX) + min));
    if (v !== ultimo.current) {
      ultimo.current = v;
      onCambiar(v);
    }
    clearTimeout(parada.current);
    parada.current = setTimeout(() => {
      const x = (ultimo.current - min) * PX;
      if (Math.abs(el.scrollLeft - x) > 0.5) el.scrollTo({ left: x, behavior: reducir ? "auto" : "smooth" });
    }, 140);
  };

  const teclas = (e: React.KeyboardEvent) => {
    const paso = e.shiftKey ? 10 : 1;
    const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? paso : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -paso : 0;
    if (!d) return;
    e.preventDefault();
    onCambiar(Math.min(max, Math.max(min, Math.round(valor) + d)));
  };

  const numeros = [];
  for (let v = Math.ceil(min / 10) * 10; v <= max; v += 10) numeros.push(v);

  return (
    <div className="rueda">
      <div ref={ref} className="rueda-pista" onScroll={alMover} onKeyDown={teclas} tabIndex={0}
        role="slider" aria-label={etiqueta} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(valor)}
        aria-valuetext={`${Math.round(valor)}${unidad ? ` ${unidad}` : ""}`}>
        <div className="rueda-regla" style={{ width: (max - min) * PX }}>
          {numeros.map((v) => <span key={v} style={{ left: (v - min) * PX }}>{v}</span>)}
        </div>
      </div>
      <i className="rueda-aguja" aria-hidden="true" />
    </div>
  );
}
