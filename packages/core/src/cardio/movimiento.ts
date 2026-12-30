import { haversine } from "./geo";
import type { Intervalo, PuntoGps } from "./tipos";

export interface OpcionesMovimiento {
  /** Por debajo de esta velocidad (m/s) se considera parado: pausa automática. */
  velocidadMin?: number;
  /** Ventana (s) sobre la que se mide la velocidad para decidir si hay movimiento. */
  ventana?: number;
  /** Pausas manuales: lo que cae dentro no cuenta ni en distancia ni en tiempo. */
  pausas?: readonly Intervalo[];
}

/** Por tramo (de un punto al siguiente): metros, segundos y si cuenta como movimiento. */
export interface Tramo { metros: number; segundos: number; enMovimiento: boolean }

const solapa = (a: number, b: number, pausas: readonly Intervalo[]) => pausas.some(([p0, p1]) => a < p1 && b > p0);

/**
 * Decide qué tramos son movimiento. Un tramo cuenta si no cae en una pausa manual y el desplazamiento neto (en línea
 * recta) de la ventana que acaba en él, entre su duración, llega al mínimo (pausa automática). Parado, el GPS deriva
 * en zigzag: en línea recta esa deriva se anula, y su distancia tampoco cuenta.
 * La ventana vuelve a empezar tras una pausa o un hueco más largo que ella (app suspendida): un tramo así se juzga
 * solo, en línea recta.
 */
export function tramos(puntos: readonly PuntoGps[], op: OpcionesMovimiento = {}): Tramo[] {
  const { velocidadMin = 0.6, ventana = 6, pausas = [] } = op;
  const metros = puntos.map((p, i) => (i ? haversine(puntos[i - 1]!, p) : 0));
  const out: Tramo[] = [];
  let j = 0; // la ventana va del punto j al i
  for (let i = 1; i < puntos.length; i++) {
    const a = puntos[i - 1]!, b = puntos[i]!;
    const segundos = (b.t - a.t) / 1000;
    if (solapa(a.t, b.t, pausas)) {
      out.push({ metros: metros[i]!, segundos, enMovimiento: false });
      j = i;
      continue;
    }
    if (segundos > ventana) j = i - 1;
    while (j < i - 1 && b.t - puntos[j + 1]!.t >= ventana * 1000) j++;
    const dt = (b.t - puntos[j]!.t) / 1000;
    out.push({ metros: metros[i]!, segundos, enMovimiento: dt > 0 && haversine(puntos[j]!, b) / dt >= velocidadMin });
    if (segundos > ventana) j = i;
  }
  return out;
}

/** Distancia y tiempo en movimiento acumulados en cada punto (los del primero son 0). */
export function acumulados(ts: readonly Tramo[]): { distancia: number[]; tiempo: number[] } {
  const distancia = [0], tiempo = [0];
  for (const t of ts) {
    distancia.push(distancia.at(-1)! + (t.enMovimiento ? t.metros : 0));
    tiempo.push(tiempo.at(-1)! + (t.enMovimiento ? t.segundos : 0));
  }
  return { distancia, tiempo };
}
