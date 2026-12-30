// Protocolo de sincronización entre la app (IndexedDB) y la API (Postgres). Lo comparten los dos lados.
import { actividadValida, trazadoValido } from "./cardio/validar";
import type { Sexo } from "./ligas";
import type { Serie, Sesion } from "./tipos";

/** Tablas que viajan al servidor. Las fotos y vídeos (`medias`) y `meta` se quedan en el móvil. */
export const TABLAS_SYNC = [
  "perfiles", "ajustes", "sesiones", "bloques", "series", "prefs", "rutinas", "carpetas", "ejerciciosUsuario", "actividades", "trazados",
] as const;
export type TablaSync = (typeof TABLAS_SYNC)[number];

/** Tablas que puede llevar una entrega del Modo Pareja (el entreno de una persona y sus ejercicios propios). */
export const TABLAS_ENTREGA = ["sesiones", "bloques", "series", "ejerciciosUsuario"] as const satisfies readonly TablaSync[];

/**
 * Sesiones de otras personas con cuenta que se apuntaron en este móvil y aún no se les han entregado. Cuentan también los
 * entrenos cuya sesión propia se borró: porque se eliminó después o porque ese día solo entrenó la otra persona.
 */
export function porEntregar(sesiones: readonly Sesion[], perfilId: string, conCuenta: ReadonlySet<string>, entregadas: ReadonlySet<string>): Sesion[] {
  const mios = new Set(sesiones.flatMap((s) => (s.perfilId === perfilId && s.parejaId ? [s.parejaId] : [])));
  return sesiones.filter((s) => !!s.parejaId && mios.has(s.parejaId) && s.perfilId !== perfilId && conCuenta.has(s.perfilId)
    && s.estado === "terminada" && !s.borrado && !entregadas.has(s.id));
}

/** Un registro de IndexedDB tal cual, con su tabla. Gana el de `actualizado` mayor. */
export interface RegistroSync {
  tabla: TablaSync;
  id: string;
  actualizado: number;
  datos: Record<string, unknown>;
}

export const LOTE_SUBIDA = 500;
export const LOTE_BAJADA = 1000;
/** Bytes (JSON) por lote, por debajo del límite de 8 MB de la API: los trazados pesan. */
export const BYTES_LOTE = 6_000_000;

/** Parte los registros en lotes de como mucho `maximo` registros y `bytes` de JSON (un registro solo siempre cabe). */
export function partirEnLotes<T>(registros: readonly T[], maximo = LOTE_SUBIDA, bytes = BYTES_LOTE): T[][] {
  const lotes: T[][] = [];
  let lote: T[] = [], tam = 0;
  for (const r of registros) {
    const t = JSON.stringify(r).length;
    if (lote.length && (lote.length >= maximo || tam + t > bytes)) { lotes.push(lote); lote = []; tam = 0; }
    lote.push(r);
    tam += t;
  }
  if (lote.length) lotes.push(lote);
  return lotes;
}

export interface RespuestaBajada { registros: RegistroSync[]; hasta: number; mas: boolean }
export interface Persona { perfilId: string; nombre: string }
export interface Cuenta { email: string; /** Cuenta con contraseña propia, y no la de Cloudflare Access. */ propia: boolean; perfil: Persona | null }
export interface EntregaPendiente { id: string; de: Persona; creada: string; registros: RegistroSync[] }

/** Un ejercicio de una sesión terminada, con sus series hechas. */
export interface BloqueCompartido { sesionId: string; ejercicioId: string; fecha: number; series: Serie[] }

/** Lo que el servidor cuenta de la otra persona a quien le apunta un entreno en pareja. */
export interface HistorialCompartido {
  pesoCorporal: number | null;
  /** Cuánto de su peso cuenta en el volumen, de 0 a 1. */
  pctPesoCorporal: number | null;
  sexo: Sexo | null;
  /** Todas sus sesiones en el servidor, también las borradas: de estas manda el servidor sobre la copia de este móvil. */
  sesiones: string[];
  bloques: BloqueCompartido[];
}

/**
 * Las veces que alguien ha hecho un ejercicio, de antigua a reciente: las del servidor y las que solo están en este
 * móvil, como un entreno que todavía no ha aceptado.
 */
export function unirHistorial(locales: readonly BloqueCompartido[], comp: HistorialCompartido, ejercicioId: string, antesDe: number): BloqueCompartido[] {
  const enServidor = new Set(comp.sesiones);
  return [...locales.filter((b) => !enServidor.has(b.sesionId)), ...comp.bloques.filter((b) => b.ejercicioId === ejercicioId && b.fecha < antesDe)]
    .sort((a, b) => a.fecha - b.fecha);
}

/** Clave primaria de cada tabla en IndexedDB. */
export const CLAVE_SYNC: Record<TablaSync, string> = {
  perfiles: "id", ajustes: "perfilId", sesiones: "id", bloques: "id", series: "id", prefs: "clave",
  rutinas: "id", carpetas: "id", ejerciciosUsuario: "id", actividades: "id", trazados: "id",
};

/**
 * ¿Pertenece el registro a ese perfil? Las series no llevan `perfilId` (cuelgan de su sesión); en el
 * servidor viven en la partición de quien las sube, así que no pueden tocar datos de nadie más.
 */
export function esDelPerfil(r: RegistroSync, perfilId: string): boolean {
  const d = r.datos;
  switch (r.tabla) {
    case "perfiles": return r.id === perfilId && d.id === perfilId;
    case "ajustes": return r.id === perfilId && d.perfilId === perfilId;
    case "prefs": return d.perfilId === perfilId && r.id.startsWith(`${perfilId}|`);
    case "series": return true;
    default: return d.perfilId === perfilId;
  }
}

export function registroValido(r: unknown): r is RegistroSync {
  if (!r || typeof r !== "object") return false;
  const x = r as Partial<RegistroSync>;
  return typeof x.tabla === "string" && (TABLAS_SYNC as readonly string[]).includes(x.tabla)
    && typeof x.id === "string" && x.id.length > 0 && x.id.length <= 200
    && typeof x.actualizado === "number" && Number.isFinite(x.actualizado)
    && !!x.datos && typeof x.datos === "object" && !Array.isArray(x.datos)
    && x.datos[CLAVE_SYNC[x.tabla as TablaSync]] === x.id
    && (x.tabla !== "actividades" || actividadValida(x.datos))
    && (x.tabla !== "trazados" || trazadoValido(x.datos));
}
