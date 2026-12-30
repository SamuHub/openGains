/**
 * Pestaña Comida: semana del día elegido y arcos de los anillos.
 * Las fechas van como texto AAAA-MM-DD en la zona del móvil; la aritmética se hace en UTC para no tropezar con
 * los cambios de hora.
 */

const aUTC = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return Date.UTC(a!, m! - 1, d!);
};
const deUTC = (t: number) => new Date(t).toISOString().slice(0, 10);

/** El día `n` días después (o antes, si es negativo). */
export const sumarDias = (iso: string, n: number) => deUTC(aUTC(iso) + n * 86_400_000);

/** Los siete días de la semana de una fecha, de lunes a domingo. */
export function semanaDe(iso: string): string[] {
  const t = aUTC(iso);
  const lunes = t - ((new Date(t).getUTCDay() + 6) % 7) * 86_400_000;
  return Array.from({ length: 7 }, (_, i) => deUTC(lunes + i * 86_400_000));
}

/**
 * Desfase de la zona del móvil en la medianoche local de ese día, en minutos y con el signo de
 * `Date.getTimezoneOffset` (Madrid en invierno: −60). El servicio de nutrición empieza el día en 00:00 UTC + desfase.
 */
export function desfaseDia(iso: string): number {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a!, m! - 1, d!).getTimezoneOffset();
}

/** Fracción del anillo que ocupa lo consumido (0–1). Sin objetivo, nada. */
export function fraccionAnillo(consumido: number, objetivo: number | null | undefined): number {
  if (!objetivo || objetivo <= 0 || !(consumido > 0)) return 0;
  return Math.min(consumido / objetivo, 1);
}

export interface Segmento { inicio: number; fin: number }

/**
 * Arcos del desglose por comida, en fracciones de vuelta y en el orden de las comidas. Lo consumido se limita a una
 * vuelta y se reparte en proporción a cada comida. Entre segmentos queda un hueco; un segmento más corto que el hueco
 * se dibuja sin él para que no desaparezca. Las comidas sin aporte no ocupan arco.
 */
export function segmentosAnillo(valores: number[], objetivo: number | null | undefined, hueco = 0.012): Segmento[] {
  const positivos = valores.map((v) => (v > 0 ? v : 0));
  const total = positivos.reduce((a, b) => a + b, 0);
  const lleno = fraccionAnillo(total, objetivo);
  if (lleno === 0) return [];
  const conAporte = positivos.filter((v) => v > 0).length;
  const segmentos: Segmento[] = [];
  let inicio = 0;
  for (const v of positivos) {
    if (v === 0) continue;
    const largo = (v / total) * lleno;
    const recorte = conAporte > 1 && largo > hueco * 2 ? hueco : 0;
    segmentos.push({ inicio, fin: inicio + largo - recorte });
    inicio += largo;
  }
  return segmentos;
}
