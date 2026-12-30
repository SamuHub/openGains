import { useEstado } from "../../estado";
import { BASE_MEDIA, type IndiceTresd, type Tresd, urlMedia } from "../catalogo/catalogo";
import { useCuerpo } from "./cuerpo";

export type { Tresd };

/** Miniatura del 3D de un ejercicio; null si no lo tiene. */
export function urlMini(id: string, tresd: IndiceTresd | null, cuerpo: string): string | null {
  const e = tresd?.ejercicios[id];
  return tresd && e ? urlMedia(`${tresd.minis}/${cuerpo}/${e.clip}.webp`) : null;
}
export const useMini = (id: string) => urlMini(id, useEstado().catalogo.tresd, useCuerpo());

/** El 3D de un ejercicio y la carpeta de sus archivos; null si no lo tiene. */
export function useTresd(id: string): { datos: Tresd; base: string } | null {
  const { tresd } = useEstado().catalogo;
  const datos = tresd?.ejercicios[id];
  return tresd && datos ? { datos, base: BASE_MEDIA + tresd.base } : null;
}
