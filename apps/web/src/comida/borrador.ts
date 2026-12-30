import type { Borrador, ItemBorrador } from "@opengains/core";
import { useCallback, useSyncExternalStore } from "react";

/**
 * Borradores de Ajustar comida, en localStorage por cuenta y comida («nueva» o el id de la guardada). Sobreviven a
 * salir de la app; Buscar, Código y Reutilizar añaden renglones al mismo borrador y vuelven a Ajustar comida.
 */
const PREFIJO = "opengains-comida-borrador";
export const clave = (uid: string, comida: string) => `${PREFIJO}:${uid}:${comida}`;

const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key?.startsWith(PREFIJO)) avisar(); });

export function leerBorrador(uid: string, comida: string): Borrador | null {
  try {
    const t = localStorage.getItem(clave(uid, comida));
    return t ? (JSON.parse(t) as Borrador) : null;
  } catch {
    return null;
  }
}

export function guardarBorrador(uid: string, comida: string, b: Borrador | null) {
  if (b) localStorage.setItem(clave(uid, comida), JSON.stringify(b));
  else localStorage.removeItem(clave(uid, comida));
  avisar();
}

/** Añade renglones a un borrador (lo crea con `base` si no existe). */
export function anadirAlBorrador(uid: string, comida: string, items: ItemBorrador[], base: () => Borrador) {
  const b = leerBorrador(uid, comida) ?? base();
  guardarBorrador(uid, comida, { ...b, items: [...b.items, ...items] });
}

export const nuevaClave = () => crypto.randomUUID();

/** El borrador guardado de una comida, reactivo a los cambios de otras pantallas y pestañas. */
export function useBorradorGuardado(uid: string, comida: string): [Borrador | null, (b: Borrador | null) => void] {
  const k = clave(uid, comida);
  const texto = useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f); }, () => localStorage.getItem(k));
  const b = texto ? (JSON.parse(texto) as Borrador) : null;
  const fijar = useCallback((x: Borrador | null) => guardarBorrador(uid, comida, x), [uid, comida]);
  return [b, fijar];
}
