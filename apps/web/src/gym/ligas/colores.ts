/** Colores de cada liga, de Hierro a Espartano: la tinta de su nombre sobre negro y la luz de su ascenso. */
export const COLORES = [
  { tinta: "#B9B4AE", luz: "#A8A29B" },
  { tinta: "#F0A566", luz: "#FF9A4A" },
  { tinta: "#E4E9EF", luz: "#DDE8F5" },
  { tinta: "#FFD15C", luz: "#FFC23A" },
  { tinta: "#BFE9E6", luz: "#8FF0E6" },
  { tinta: "#A9DBFF", luz: "#69BDFF" },
  { tinta: "#FF5145", luz: "#FF3B2E" },
] as const;
/** Diamante se forja en frío. */
export const FRIA = 5;

/** La lambda de Esparta, en un cuadro de lado 1. */
export const LAMBDA = [[-0.105, -0.47], [0.105, -0.47], [0.47, 0.42], [0.245, 0.42], [0, -0.17], [-0.245, 0.42], [-0.47, 0.42]] as const;
