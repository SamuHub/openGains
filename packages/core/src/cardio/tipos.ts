/** Actividad: carrera y caminata con GPS o importadas, y deportes registrados a mano. */
import type { Sincronizable } from "../tipos";
import type { Marca, Parcial } from "./parciales";
import type { TrazadoCodificado } from "./trazado";
import type { DeporteGps, DeporteManual, Intensidad } from "./deportes";
import type { DetalleDeporte } from "./detalles";

/** Un punto del GPS: tiempo en ms (época Unix), grados y metros. */
export interface PuntoGps {
  t: number;
  lat: number;
  lon: number;
  ele?: number | null;
  /** Precisión horizontal que da el navegador, en metros. */
  precision?: number | null;
}

/** Intervalo de tiempo [desde, hasta] en ms. */
export type Intervalo = readonly [number, number];

/** Carrera y caminata llevan GPS; el resto se registra a mano (`deportes.ts`). */
export type Deporte = DeporteGps | DeporteManual;

/** Una actividad de cardio con su resumen ya calculado. Su trazado va aparte (tabla `trazados`, mismo id). */
export interface Actividad extends Sincronizable {
  perfilId: string;
  deporte: Deporte;
  inicio: number;
  fin: number;
  /** Segundos de principio a fin y en movimiento. */
  duracion: number;
  enMovimiento: number;
  /** Metros. */
  distancia: number;
  /** Desnivel positivo en metros. */
  desnivel: number;
  kcal: number | null;
  /** `manual`: deporte registrado a mano, sin distancia ni trazado. */
  fuente: "gps" | "archivo" | "manual";
  /** Solo en los deportes a mano. */
  intensidad?: Intensidad;
  /** Solo en los deportes con detalles propios (escalada y fútbol, `detalles.ts`), y opcional. */
  detalle?: DetalleDeporte;
  nota: string;
  /** De 1 a 5, como la valoración del entreno; null sin indicar. */
  sensacion: number | null;
  parciales: Parcial[];
  mejoresMarcas: Marca[];
}

/** Puntos de una actividad (id = el de la actividad), codificados. Pesa: se sincroniza aparte y con límite. */
export interface Trazado extends Sincronizable {
  perfilId: string;
  puntos: TrazadoCodificado;
}
