import type { Actividad, Bloque, Carpeta, Ejercicio, Grabacion, PuntoGps, Rutina, Serie, Sesion, Trazado } from "@opengains/core";
import Dexie, { type EntityTable } from "dexie";

export interface Perfil { id: string; nombre: string; creado: number; actualizado: number }

export interface Ajustes {
  perfilId: string;
  descanso: number; // segundos
  pesoCorporal: number | null;
  pctPesoCorporal: number; // 0–1
  sonido: boolean;
  vibracion: boolean;
  /** Objetivo semanal de días de entreno. */
  objetivoDias: number;
  /** Objetivo semanal de series efectivas por músculo. */
  objetivoSeries: number;
  /** «Mi gimnasio»: material disponible (null = sin configurar). */
  materiales: string[] | null;
  /** Avisos por voz en el descanso y en la carrera. */
  voz: boolean;
  /** Cuerpo de los ejercicios en 3D. Sin elegir, el del plan de comida: ver gym/tresd/cuerpo.tsx. */
  cuerpo: "male" | "female" | null;
  /** Con quién se comparan las ligas. Sin elegir, el del plan de comida o, si no, el del 3D. */
  sexo?: "male" | "female" | null;
  actualizado: number;
}

/** Por perfil y ejercicio: favorito, nota personal y descanso propio. */
export interface PrefEjercicio {
  clave: string; // `${perfilId}|${ejercicioId}`
  perfilId: string;
  ejercicioId: string;
  favorito: 0 | 1;
  nota: string;
  descanso: number | null;
  actualizado: number;
}

export interface Meta { clave: string; valor: unknown }

/** Ejercicio creado por el usuario (id «u-…»). La foto o el vídeo van en la tabla `medias`. */
export interface EjercicioUsuario extends Ejercicio {
  perfilId: string;
  mediaId: string | null;
  actualizado: number;
  borrado?: 0 | 1;
}
export interface Media { id: string; blob: Blob; tipo: string; actualizado: number }
/** Punto del GPS de una grabación en curso (n: autonumérico). Solo vive en el móvil hasta que se termina. */
export interface PuntoGrabacion extends PuntoGps { n?: number; grabacionId: string }

export interface ArchivoCardio { id: string; fichero: File; recibido: number }

export const db = new Dexie("opengains") as Dexie & {
  perfiles: EntityTable<Perfil, "id">;
  ajustes: EntityTable<Ajustes, "perfilId">;
  sesiones: EntityTable<Sesion, "id">;
  bloques: EntityTable<Bloque, "id">;
  series: EntityTable<Serie, "id">;
  prefs: EntityTable<PrefEjercicio, "clave">;
  meta: EntityTable<Meta, "clave">;
  rutinas: EntityTable<Rutina, "id">;
  carpetas: EntityTable<Carpeta, "id">;
  ejerciciosUsuario: EntityTable<EjercicioUsuario, "id">;
  medias: EntityTable<Media, "id">;
  actividades: EntityTable<Actividad, "id">;
  trazados: EntityTable<Trazado, "id">;
  grabaciones: EntityTable<Grabacion, "id">;
  puntosGrabacion: EntityTable<PuntoGrabacion, "n">;
  archivosCardio: EntityTable<ArchivoCardio, "id">;
};

db.version(1).stores({
  perfiles: "id",
  ajustes: "perfilId",
  sesiones: "id, perfilId, [perfilId+estado], [perfilId+inicio]",
  bloques: "id, sesionId, perfilId, [perfilId+ejercicioId+fecha]",
  series: "id, sesionId, bloqueId",
  prefs: "clave, perfilId",
  meta: "clave",
});
db.version(2).stores({
  rutinas: "id, perfilId",
  carpetas: "id, perfilId",
  ejerciciosUsuario: "id, perfilId",
  medias: "id",
});
db.version(3).stores({
  sesiones: "id, perfilId, [perfilId+estado], [perfilId+inicio], parejaId",
});
// Cardio. `actualizado` indexado: la sincronización busca los cambios sin leer todos los trazados.
db.version(4).stores({
  actividades: "id, perfilId, [perfilId+inicio], actualizado",
  trazados: "id, perfilId, actualizado",
});
// Grabación en curso: cada punto se guarda al llegar, así cerrar la app no pierde la carrera. No se sincroniza.
db.version(5).stores({
  grabaciones: "id, perfilId",
  puntosGrabacion: "++n, grabacionId",
});

db.version(6).stores({ archivosCardio: "id, recibido" });

// Las fotos y vídeos (medias) no van en la exportación JSON: pesan demasiado.
export const TABLAS = [
  "perfiles", "ajustes", "sesiones", "bloques", "series", "prefs", "rutinas", "carpetas", "ejerciciosUsuario", "actividades", "trazados",
] as const;

export const ajustesPorDefecto = (perfilId: string): Ajustes => ({
  perfilId, descanso: 120, pesoCorporal: null, pctPesoCorporal: 1, sonido: true, vibracion: true,
  objetivoDias: 3, objetivoSeries: 10, materiales: null, voz: true, cuerpo: null, actualizado: Date.now(),
});
