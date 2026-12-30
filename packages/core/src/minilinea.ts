/**
 * Trazo de una línea pequeña (sin ejes) en una caja de `ancho` × `alto`, con un margen para el punto final.
 * Los huecos (null) conservan su sitio en el eje X y la línea los salta, así varias líneas con las mismas semanas
 * quedan alineadas. Hacen falta dos valores como mínimo.
 */
export function rutaMiniLinea(valores: readonly (number | null)[], ancho: number, alto: number, margen = 3): { d: string; fin: { x: number; y: number } } | null {
  const puntos = valores.flatMap((v, i) => (v === null ? [] : [[i, v] as const]));
  if (puntos.length < 2) return null;
  const ys = puntos.map(([, v]) => v);
  const min = Math.min(...ys), max = Math.max(...ys);
  const sx = (i: number) => margen + (i / (valores.length - 1)) * (ancho - 2 * margen);
  const sy = (v: number) => (max === min ? alto / 2 : margen + ((max - v) / (max - min)) * (alto - 2 * margen));
  const d = puntos.map(([i, v], k) => `${k ? "L" : "M"}${sx(i).toFixed(1)} ${sy(v).toFixed(1)}`).join("");
  const [ui, uv] = puntos.at(-1)!;
  return { d, fin: { x: sx(ui), y: sy(uv) } };
}
