/**
 * Progreso combinado: por semanas, la tendencia del peso junto al 1RM estimado del ejercicio principal
 * y el volumen del gym, para ver si la fuerza se mantiene al cambiar el peso.
 */
import { cuenta, e1rm, type OpcionesVolumen, volumenSerie } from "./calculos";
import { type Entrada, inicioSemana } from "./estadisticas";

export interface SemanaCombinada { inicio: number; peso: number | null; e1rm: number | null; volumen: number }
export interface ProgresoCombinado {
  semanas: SemanaCombinada[];
  /** Ejercicio con carga que más sesiones tiene en el periodo (si empatan, el de más volumen); null sin ninguno. */
  ejercicioId: string | null;
}

const diaLocal = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Lunes de cada semana (hora local) que toca [desde, hasta). */
export function semanasEntre(desde: number, hasta: number): number[] {
  const out: number[] = [];
  const d = new Date(inicioSemana(desde));
  while (d.getTime() < hasta) {
    out.push(d.getTime());
    d.setDate(d.getDate() + 7); // por fecha y no sumando milisegundos: el cambio de hora no la descuadra
  }
  return out;
}

export function progresoCombinado({ entradas, pesos, desde, hasta, op }: {
  entradas: readonly Entrada[];
  /** Pesadas con su día local (AAAA-MM-DD). */
  pesos: readonly { dia: string; kg: number }[];
  desde: number;
  hasta: number;
  op?: OpcionesVolumen;
}): ProgresoCombinado {
  const inicios = semanasEntre(desde, hasta);
  const limites = inicios.map((t) => diaLocal(t));
  const semanaDe = (t: number) => {
    let i = -1;
    for (let k = 0; k < inicios.length && inicios[k]! <= t; k++) i = k;
    return i;
  };
  const semanaDeDia = (dia: string) => {
    let i = -1;
    for (let k = 0; k < limites.length && limites[k]! <= dia; k++) i = k;
    return i;
  };

  // Ejercicio principal: el de carga con más sesiones en el periodo y, si empatan, el de más volumen (los básicos).
  const sesiones = new Map<string, { n: Set<string>; volumen: number }>();
  for (const e of entradas) {
    if (e.fecha < desde || e.fecha >= hasta || e.ejercicio.tipo !== "fuerza" || e.ejercicio.registro !== "peso_reps") continue;
    if (!e.series.some((s) => cuenta(s) && (s.kg ?? 0) > 0 && (s.reps ?? 0) > 0)) continue;
    const x = sesiones.get(e.ejercicio.id) ?? { n: new Set<string>(), volumen: 0 };
    x.n.add(e.sesionId);
    x.volumen += e.series.reduce((t, s) => t + volumenSerie(s, e.ejercicio), 0);
    sesiones.set(e.ejercicio.id, x);
  }
  const ejercicioId = [...sesiones].sort((a, b) => b[1].n.size - a[1].n.size || b[1].volumen - a[1].volumen)[0]?.[0] ?? null;

  const semanas: SemanaCombinada[] = inicios.map((inicio) => ({ inicio, peso: null, e1rm: null, volumen: 0 }));
  const kgs: number[][] = inicios.map(() => []);
  for (const p of pesos) {
    const i = semanaDeDia(p.dia);
    if (i >= 0 && p.dia < diaLocal(hasta)) kgs[i]!.push(p.kg);
  }
  kgs.forEach((xs, i) => { semanas[i]!.peso = media(xs); });
  for (const e of entradas) {
    if (e.fecha < desde || e.fecha >= hasta || e.ejercicio.tipo !== "fuerza") continue;
    const s = semanas[semanaDe(e.fecha)];
    if (!s) continue;
    for (const serie of e.series) {
      s.volumen += volumenSerie(serie, e.ejercicio, op);
      if (e.ejercicio.id === ejercicioId && cuenta(serie)) {
        const v = e1rm(serie.kg ?? 0, serie.reps ?? 0);
        if (v > 0) s.e1rm = Math.max(s.e1rm ?? 0, v);
      }
    }
  }
  return { semanas, ejercicioId };
}

/** Primer y último valor de una serie con huecos; null si no hay dos. */
export function extremos(valores: readonly (number | null)[]): { primero: number; ultimo: number } | null {
  const xs = valores.filter((v): v is number => v !== null);
  return xs.length >= 2 ? { primero: xs[0]!, ultimo: xs.at(-1)! } : null;
}
