import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { SincronizarComida } from "../comida/cola";
import { clienteConsultas } from "./consultas";
import { persistirConsultas } from "./persistencia";
import { vigilarInvalidaciones } from "./tiempoReal";

// Antes de pintar: así, sin conexión, la comida sale ya con lo último que se cargó.
if (typeof window !== "undefined") persistirConsultas(clienteConsultas);

/**
 * Caché de consultas del servicio de nutrición (guardada en el móvil), su invalidación por WebSocket (que solo se
 * conecta si hay consultas en uso) y el envío de la cola de comidas guardadas sin conexión.
 */
export function ProveedorNutricion({ children }: { children: ReactNode }) {
  useEffect(() => vigilarInvalidaciones(clienteConsultas), []);
  return <QueryClientProvider client={clienteConsultas}><SincronizarComida />{children}</QueryClientProvider>;
}
