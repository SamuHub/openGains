/**
 * Desnivel positivo y negativo con histéresis: el ruido del GPS (subidas y bajadas de 1–2 m) no se suma porque, para
 * cambiar de sentido, la altitud tiene que alejarse `umbral` metros del último extremo. Mientras se sigue en el mismo
 * sentido, cada metro nuevo cuenta (así una cuesta no pierde el umbral). Las altitudes null se saltan.
 */
export function desnivel(alturas: readonly (number | null | undefined)[], umbral = 4): { subida: number; bajada: number } {
  let subida = 0, bajada = 0;
  let ref: number | null = null;
  let sentido: -1 | 0 | 1 = 0;
  for (const h of alturas) {
    if (h == null || !Number.isFinite(h)) continue;
    if (ref === null) { ref = h; continue; }
    const d = h - ref;
    if (d > 0 && (sentido === 1 || d >= umbral)) { subida += d; ref = h; sentido = 1; }
    else if (d < 0 && (sentido === -1 || -d >= umbral)) { bajada -= d; ref = h; sentido = -1; }
  }
  return { subida, bajada };
}
