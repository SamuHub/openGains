import { useNavigate } from "react-router";

/**
 * Volver de una pantalla de detalle: retrocede en el historial si se llegó desde la app (así la transición es «vuelve»
 * y no se apilan pantallas) y, si se abrió directamente, va a `destino`.
 */
export function useVolver(destino: string) {
  const nav = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) nav(-1); else nav(destino, { replace: true });
  };
}
