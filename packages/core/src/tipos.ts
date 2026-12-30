// Tipos compartidos por la app y el servidor.

export type Registro = "peso_reps" | "reps" | "lastre" | "asistencia" | "tiempo" | "distancia_tiempo";
/** «movilidad» ya no se ofrece: solo la tienen los ejercicios retirados y los propios de antes. */
export type TipoEjercicio = "fuerza" | "movilidad";
export type Estilo = "estatico" | "dinamico" | "rodillo" | null;

/** Ejercicio del catálogo (generado por pipeline/build.py) o creado por el usuario. */
export interface Ejercicio {
  id: string;
  origen: "fuerza" | "tresd" | "repdb" | "freedb" | "usuario";
  nombre: string;
  alias: string[];
  tipo: TipoEjercicio;
  registro: Registro;
  principal: string[];
  secundarios: string[];
  regiones_extra: string[];
  articulaciones: string[];
  material: string;
  dificultad: "principiante" | "intermedio" | "avanzado" | null;
  unilateral: boolean;
  estilo: Estilo;
  descripcion: string | null;
  pasos: string[];
  consejos: string[];
  media: { imagen: string; animacion?: string; w: number; h: number; fondo: "blanco" | "foto"; video?: boolean } | null;
  atribucion: string;
  grupo?: string;
}

export interface Musculo { nombre: string; regiones: string[]; zona: string; patron: string | null }
export interface Taxonomia {
  musculos: Record<string, Musculo>;
  materiales: string[];
}

/** Campos comunes para la sincronización (gana la última escritura por registro). */
export interface Sincronizable {
  id: string;
  actualizado: number;
  borrado?: 0 | 1;
}

export type TipoSerie = "normal" | "calentamiento" | "aproximacion" | "drop" | "fallo" | "rest_pause";

export interface Serie extends Sincronizable {
  sesionId: string;
  bloqueId: string;
  orden: number;
  tipo: TipoSerie;
  kg: number | null;
  reps: number | null;
  segundos: number | null;
  metros: number | null;
  hecha: 0 | 1;
  hechaEn: number | null;
  nota?: string;
  /** Lado en ejercicios unilaterales registrados por lados. Cada lado cuenta media serie. */
  lado?: "izq" | "der" | null;
  /** De la movilidad de antes, medida por respiraciones en vez de por tiempo. */
  respiraciones?: number | null;
}

/** Objetivo que trae un ejercicio cuando el entreno sale de una rutina. */
export interface Objetivo {
  series: number;
  repsMin: number | null;
  repsMax: number | null;
  kg: number | null;
  segundos: number | null;
}

export interface Bloque extends Sincronizable {
  sesionId: string;
  perfilId: string;
  ejercicioId: string;
  orden: number;
  fecha: number; // inicio de la sesión, para buscar «lo de la última vez»
  descanso: number | null; // segundos; null = el de ajustes
  nota?: string;
  objetivo?: Objetivo | null;
  /** Registrar izquierda y derecha por separado. */
  porLados?: boolean;
  /** De la movilidad de antes: medir por respiraciones. */
  medida?: "respiraciones" | null;
  /** De la movilidad de antes: sensación de tensión de 1 (suelto) a 5 (muy tenso). */
  tension?: number | null;
  /** De antes: añadido por la movilidad guiada enganchada a una rutina. */
  guiado?: "calentamiento" | "vuelta" | null;
  /** Modo Pareja: clave común de los bloques que forman una misma tarjeta (una cara por participante). */
  tarjeta?: string | null;
}

export interface RutinaEjercicio {
  ejercicioId: string;
  series: number;
  repsMin: number | null;
  repsMax: number | null;
  kg: number | null;
  segundos: number | null;
  descanso: number | null;
  porLados?: boolean;
}

export interface Rutina extends Sincronizable {
  perfilId: string;
  carpetaId: string | null;
  nombre: string;
  nota?: string;
  ejercicios: RutinaEjercicio[];
  /** De antes, sin uso: rutinas de movilidad enganchadas (id de rutina propia o predefinida «pre-…»). */
  calentamientoId?: string | null;
  vueltaCalmaId?: string | null;
  orden: number;
}

export interface Carpeta extends Sincronizable { perfilId: string; nombre: string; orden: number }

export interface Sesion extends Sincronizable {
  perfilId: string;
  nombre: string;
  inicio: number;
  fin: number | null;
  estado: "activa" | "terminada";
  nota?: string;
  valoracion?: number | null;
  rutinaId?: string | null;
  /** Cronómetro o cuenta atrás en marcha de una serie por tiempo. */
  crono?: { serieId: string; inicio: number; objetivo: number | null } | null;
  /** Descanso en curso: marca de tiempo en la que termina. Sobrevive a cerrar la app. */
  descansoHasta?: number | null;
  descansoDuracion?: number | null;
  /** Modo Pareja: identificador común de las sesiones de un mismo entreno (una por participante). */
  parejaId?: string | null;
}
