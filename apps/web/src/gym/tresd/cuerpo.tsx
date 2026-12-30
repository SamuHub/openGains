import { useQuery } from "@tanstack/react-query";
import { createContext, use, useCallback, useMemo, type ReactNode } from "react";
import type { Ajustes } from "../../db/db";
import { useEstado } from "../../estado";
import { useDuenoDelMovil } from "../../lib/peso";
import { consultaNutricion } from "../../servicios/consultas";

type Cuerpo = "male" | "female";
const Ctx = createContext<{ cuerpo: Cuerpo; plan: Cuerpo | null; dueno: string | null }>({ cuerpo: "male", plan: null, dueno: null });

/**
 * Cuerpo de los ejercicios en 3D: el elegido en Perfil o, si no se ha tocado, el del plan de comida, que ya
 * pregunta «Hombre» o «Mujer». El plan es de la cuenta dueña del móvil: las demás personas empiezan con el de hombre.
 * Las ligas siguen la misma regla con su propio ajuste, porque el muñeco del 3D se elige por gusto.
 * Va en un contexto porque lo usan todas las miniaturas, y así la consulta se hace una vez y no en cada fila.
 */
export function ProveedorCuerpo({ children }: { children: ReactNode }) {
  const { perfilId, ajustes } = useEstado();
  const dueno = useDuenoDelMovil() ?? null, esDueno = dueno === perfilId;
  // También hace falta si la activa es otra persona: la dueña puede entrenar con ella en pareja.
  const datos = useQuery({ ...consultaNutricion("/onboarding"), enabled: !!dueno && !(esDueno && ajustes.cuerpo && ajustes.sexo) });
  const plan = datos.data?.profile?.equation ?? null;
  const cuerpo = ajustes.cuerpo ?? (esDueno ? plan : null) ?? "male";
  const valor = useMemo(() => ({ cuerpo, plan, dueno }), [cuerpo, plan, dueno]);
  return <Ctx value={valor}>{children}</Ctx>;
}

export const useCuerpo = () => use(Ctx).cuerpo;
/** El sexo con el que se comparan las ligas de una persona. */
export function useSexoDe() {
  const { plan, dueno } = use(Ctx);
  return useCallback((perfilId: string, a: Pick<Ajustes, "sexo" | "cuerpo">): Cuerpo =>
    a.sexo ?? (perfilId === dueno ? plan : null) ?? a.cuerpo ?? "male", [plan, dueno]);
}
