import { createContext, use, type ReactNode } from "react";
import type { Catalogo } from "./gym/catalogo/catalogo";
import type { Ajustes } from "./db/db";

interface Estado {
  perfilId: string; catalogo: Catalogo; ajustes: Ajustes;
  /** Cambia la persona que usa la app en este móvil. */
  cambiarPerfil: (id: string) => void;
}
const Ctx = createContext<Estado | null>(null);

export function ProveedorEstado({ valor, children }: { valor: Estado; children: ReactNode }) {
  return <Ctx value={valor}>{children}</Ctx>;
}

export function useEstado(): Estado {
  const v = use(Ctx);
  if (!v) throw new Error("useEstado fuera del proveedor");
  return v;
}
