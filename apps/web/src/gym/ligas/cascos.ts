import { FRIA } from "./colores";
import { type Dibujo, type Horneado, type Lienzo, lienzo, Pieza } from "./relieve";

/**
 * Los cascos de las ligas: un corintio visto de frente. Cada liga tiene su material y su pieza propia (laurel,
 * lanzas, cristal…), que está desde la división III; la III es sobria y gastada, la II la de diario y la I la de gala.
 * El dibujo va de −1 a 1, con la y hacia abajo.
 */
const TAU = Math.PI * 2;

const LIGAS = [
  { metal: "#8F8B88", adorno: "#B4AFAA", canto: "#4A4644", ambiente: [0.8, 0.82, 0.88], rug: 0.5 },
  { metal: "#C1743A", adorno: "#E0995A", canto: "#7A421C", ambiente: [1, 0.86, 0.74], rug: 0.28 },
  { metal: "#C9CDD2", adorno: "#EEF1F4", canto: "#83878D", ambiente: [0.9, 0.95, 1.05], rug: 0.18 },
  { metal: "#F0B63A", adorno: "#FFD873", canto: "#9A6410", ambiente: [1.05, 0.93, 0.72], rug: 0.11 },
  { metal: "#A9C4C6", adorno: "#E6F4F2", canto: "#54767A", ambiente: [0.78, 1, 1.05], rug: 0.13 },
  { metal: "#7FC4FF", adorno: "#D8F0FF", canto: "#3E7FC4", ambiente: [0.75, 0.9, 1.2], rug: 0.07 },
  { metal: "#4A3E40", adorno: "#E8B04A", canto: "#5E0F0B", ambiente: [1.05, 0.8, 0.76], rug: 0.2 },
] as const;
const [HIERRO, BRONCE, PLATA, ORO, PLATINO, DIAMANTE, ESPARTANO] = [0, 1, 2, 3, 4, FRIA, 6];

/** Penacho de crin por liga y división: radio de fuera, apertura en radianes y color. */
const CRESTAS: Record<number, [number, number, string][]> = {
  [BRONCE!]: [[0.66, 0.3, "#5E3A22"], [0.74, 0.46, "#7A4326"], [0.86, 0.68, "#A33A1C"]],
  [PLATA!]: [[0.78, 0.56, "#59626F"], [0.88, 0.8, "#4C5A6E"], [0.95, 0.92, "#3F6BA8"]],
  [ORO!]: [[0.88, 0.72, "#E3D6BB"], [1, 0.95, "#F1E6CC"], [1.1, 1.06, "#FFF6E0"]],
  [PLATINO!]: [[0.92, 0.86, "#C3D2D1"], [1.03, 1.12, "#E9F4F2"], [1.01, 1.34, "#F6FFFD"]],
  [ESPARTANO!]: [[1.12, 1.38, "#C8140E"]],
};
/** Cristales de Diamante, del centro hacia fuera. */
const CRISTALES = [[0.98, 0.86, 0.74], [1.14, 1.04, 0.95, 0.84, 0.74], [1.24, 1.1, 1.16, 0.98, 1.02, 0.84, 0.8]];
/** Gema de la frente en la división I. */
const GEMAS: Record<number, string> = { [PLATA!]: "#2F7BFF", [ORO!]: "#E3170C", [PLATINO!]: "#19D6C4", [DIAMANTE!]: "#FFFFFF" };
/** Centro del que salen la cresta y los cristales. */
const CORONA = -0.12;

// ---------------------------------------------------------------------------- azar repetible y relieves

const azar = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
function ruido(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (azar(i, j) * (1 - a) + azar(i + 1, j) * a) * (1 - b) + (azar(i, j + 1) * (1 - a) + azar(i + 1, j + 1) * a) * b;
}
/** Golpes de martillo: celdas hundidas alrededor de puntos al azar. */
const martillo = (escala: number, hondo: number) => (x: number, y: number) => {
  if (Math.hypot(x, y) >= 0.8) return 0;
  const X = x * escala, Y = y * escala, i = Math.floor(X), j = Math.floor(Y);
  let m = 9;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++)
    m = Math.min(m, Math.hypot(i + a + azar(i + a, j + b) - X, j + b + azar(j + b + 9, i + a) - Y));
  return hondo * Math.min(m, 0.75) ** 2;
};
/** Mechones de la crin. */
const crin = (alto: number) => (x: number, y: number, _d: number, t: number) => {
  const a = Math.atan2(y - CORONA, x), r = Math.hypot(x, y - CORONA);
  return t * (alto + 0.018 * Math.sin(a * 58 + Math.sin(r * 14) * 0.5) + 0.012 * Math.sin(a * 133 + r * 9));
};
const boveda = (x: number, y: number, t: number) => {
  const u = x / 0.53, v = (y + 0.02) / 0.95;
  const arista = y < -0.12 ? 0.05 * Math.exp(-((x / 0.035) ** 2)) : 0;
  return t * 0.05 + 0.52 * Math.sqrt(Math.max(0, 1 - u * u * 0.92)) * (1 - 0.18 * v * v) + arista;
};
const SEMILLAS = Array.from({ length: 34 }, (_, i) => [Math.abs(azar(i, 3) - 0.5) * 1.05, azar(i, 8) * 1.45 - 0.66] as const);
/** Caras talladas del cristal, iguales a los dos lados. */
const facetas = (x: number, y: number) => {
  let m = 9, id = 0;
  SEMILLAS.forEach(([a, b], i) => { const d = (Math.abs(x) - a) ** 2 + (y - b) ** 2; if (d < m) { m = d; id = i; } });
  return 0.44 * ((azar(id, 1) - 0.5) * Math.abs(x) + (azar(id, 2) - 0.5) * y);
};

// ---------------------------------------------------------------------------- trazos

type Punto = readonly [number, number];
const poligono = (x: Lienzo, p: readonly Punto[]) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
const punto = (x: Lienzo, a: number, b: number, r: number) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); };
const espejo = (f: Dibujo): Dibujo => (x) => { for (const s of [1, -1]) { x.save(); x.scale(s, 1); f(x); x.restore(); } };
/** Dibuja aparte y lo pone encima con la misma posición: para recortar sin borrar lo que ya hay. */
const aparte = (f: Dibujo): Dibujo => (x) => {
  const y = lienzo();
  y.setTransform(x.getTransform());
  y.fillStyle = y.strokeStyle = "#fff";
  f(y);
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.drawImage(y.canvas, 0, 0);
  x.restore();
};

const contorno = (x: Lienzo) => {
  x.beginPath();
  x.moveTo(0, -0.66);
  x.bezierCurveTo(0.32, -0.66, 0.49, -0.44, 0.49, -0.12);
  x.bezierCurveTo(0.49, 0.08, 0.455, 0.16, 0.47, 0.3);
  x.bezierCurveTo(0.48, 0.42, 0.53, 0.5, 0.5, 0.57);
  x.bezierCurveTo(0.38, 0.6, 0.22, 0.68, 0.085, 0.82);
  x.bezierCurveTo(0.05, 0.7, 0.05, 0.6, 0.05, 0.5);
  x.lineTo(-0.05, 0.5);
  x.bezierCurveTo(-0.05, 0.6, -0.05, 0.7, -0.085, 0.82);
  x.bezierCurveTo(-0.22, 0.68, -0.38, 0.6, -0.5, 0.57);
  x.bezierCurveTo(-0.53, 0.5, -0.48, 0.42, -0.47, 0.3);
  x.bezierCurveTo(-0.455, 0.16, -0.49, 0.08, -0.49, -0.12);
  x.bezierCurveTo(-0.49, -0.44, -0.32, -0.66, 0, -0.66);
  x.closePath();
};
const silueta: Dibujo = (x) => { contorno(x); x.fill(); };
const borde = (ancho: number): Dibujo => (x) => { x.save(); contorno(x); x.clip(); x.lineWidth = ancho * 2; x.stroke(); x.restore(); };
const ojos = espejo((x) => {
  x.beginPath();
  x.moveTo(0.062, -0.02);
  x.bezierCurveTo(0.12, -0.15, 0.27, -0.17, 0.395, -0.075);
  x.bezierCurveTo(0.35, 0.035, 0.24, 0.095, 0.135, 0.085);
  x.bezierCurveTo(0.1, 0.2, 0.092, 0.42, 0.088, 0.84);
  x.lineTo(-0.01, 0.84); x.lineTo(-0.01, 0.28); x.lineTo(0.05, 0.22);
  x.closePath();
  x.fill();
});
const nariz: Dibujo = (x) => {
  x.beginPath();
  x.moveTo(-0.085, -0.13); x.lineTo(0.085, -0.13);
  x.bezierCurveTo(0.05, 0.02, 0.062, 0.14, 0.056, 0.24);
  x.lineTo(0, 0.37); x.lineTo(-0.056, 0.24);
  x.bezierCurveTo(-0.062, 0.14, -0.05, 0.02, -0.085, -0.13);
  x.closePath();
  x.fill();
};
/** Trozos que le faltan al Hierro III. */
const mella: Dibujo = (x) => {
  x.save();
  x.globalCompositeOperation = "destination-out";
  poligono(x, [[0.2, -0.8], [0.235, -0.52], [0.3, -0.47], [0.315, -0.38], [0.39, -0.4], [0.7, -0.5]]);
  poligono(x, [[-0.7, 0.5], [-0.44, 0.47], [-0.4, 0.56], [-0.33, 0.55], [-0.3, 0.8], [-0.7, 0.8]]);
  x.restore();
};
const cara = (rota: boolean): Dibujo => aparte((x) => {
  silueta(x);
  x.globalCompositeOperation = "destination-out";
  ojos(x);
  x.globalCompositeOperation = "source-over";
  nariz(x);
  if (rota) mella(x);
});
const ceja = (ancho: number) => espejo((x) => {
  x.lineWidth = ancho; x.lineCap = "round";
  x.beginPath();
  x.moveTo(0, -0.11);
  x.bezierCurveTo(0.09, -0.17, 0.13, -0.25, 0.24, -0.25);
  x.bezierCurveTo(0.34, -0.25, 0.41, -0.18, 0.455, -0.08);
  x.stroke();
});
const mirada = espejo((x) => { x.beginPath(); x.ellipse(0.225, -0.035, 0.075, 0.024, 0.12, 0, TAU); x.fill(); });
const rombo = (alto: number, bajo: number, ancho: number): Dibujo => (x) => poligono(x, [[0, -0.42 - alto], [ancho, -0.42], [0, -0.42 + bajo], [-ancho, -0.42]]);
const volutas = (conMejillas: boolean) => espejo((x) => {
  x.lineWidth = 0.02; x.lineCap = "round";
  const espiral = (cx: number, cy: number, r: number, desde: number, sentido: number) => {
    x.beginPath();
    for (let i = 0; i <= 34; i++) {
      const a = desde + (sentido * i * 4.4 * Math.PI) / 34 / 1.6, q = r * (1 - i / 40);
      if (i) x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); else x.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    x.stroke();
  };
  espiral(0.29, -0.4, 0.085, 2.4, 1);
  if (!conMejillas) return;
  espiral(0.3, 0.36, 0.1, -2.2, -1);
  x.beginPath(); x.moveTo(0.215, 0.42); x.quadraticCurveTo(0.16, 0.52, 0.15, 0.64); x.stroke();
});
const REMACHES: Punto[] = [[0.4, 0.14], [0.395, 0.27], [0.405, 0.4], [0.33, 0.5], [0.22, 0.57], [0.13, 0.67], [0.42, -0.3], [0.33, -0.46], [0.19, -0.56]];
const TAJOS = [[-0.34, -0.5, -0.12, -0.3], [0.2, 0.5, 0.4, 0.36], [0.28, -0.42, 0.4, -0.3], [-0.4, 0.16, -0.2, 0.3], [-0.16, -0.56, -0.04, -0.4], [-0.36, 0.42, -0.24, 0.52], [0.1, -0.5, 0.2, -0.28]] as const;

const cresta = (r0: number, r1: number, abre: number): Dibujo => (x) => {
  const a0 = -Math.PI / 2 - abre, a1 = -Math.PI / 2 + abre;
  x.beginPath();
  x.arc(0, CORONA, r0, a1, a0, true);
  for (let i = 0; i <= 46; i++) {
    const a = a0 + ((a1 - a0) * i) / 46, r = r1 * (1 + 0.035 * (i % 2 ? -1 : 0.4) + 0.02 * Math.sin(i * 2.7));
    x.lineTo(Math.cos(a) * r, CORONA + Math.sin(a) * r);
  }
  x.closePath();
  x.fill();
};
const enArco = (r: number, abre: number, f: (x: Lienzo, a: number, b: number) => void): Dibujo => (x) => {
  const n = Math.round(abre * 10);
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 - abre * 0.96 + (2 * abre * 0.96 * i) / n; f(x, Math.cos(a) * r, CORONA + Math.sin(a) * r); }
};
const lanzas = (que: "asta" | "punta", angulo: number, largo: number): Dibujo => (x) => {
  for (const s of [-1, 1]) {
    x.save(); x.translate(0, 0.1); x.rotate(s * angulo);
    if (que === "asta") x.fillRect(-0.019, -largo + 0.2, 0.038, largo * 2 - 0.3);
    else {
      poligono(x, [[0, -largo], [0.058, -largo + 0.17], [0.024, -largo + 0.27], [-0.024, -largo + 0.27], [-0.058, -largo + 0.17]]);
      poligono(x, [[-0.026, largo - 0.16], [0.026, largo - 0.16], [0, largo - 0.01]]);
    }
    x.restore();
  }
};
const RAMA = { r: 0.8, y: 0.06, desde: 0.34 };
const tallo = (hasta: number) => espejo((x) => { x.lineWidth = 0.018; x.beginPath(); x.arc(0, RAMA.y, RAMA.r, Math.PI / 2 - hasta, Math.PI / 2 - RAMA.desde); x.stroke(); });
const hojas = (hasta: number, n: number) => espejo((x) => {
  const hoja = (px: number, py: number, giro: number, l: number, w: number) => {
    x.save(); x.translate(px, py); x.rotate(giro);
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.quadraticCurveTo(l * 0.45, w, 0, 0); x.fill();
    x.restore();
  };
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 - RAMA.desde - ((hasta - RAMA.desde) * i) / (n - 1), px = Math.cos(a) * RAMA.r, py = RAMA.y + Math.sin(a) * RAMA.r, e = 1 - (0.35 * i) / n;
    for (const lado of [-0.55, 0.55]) hoja(px, py, a - Math.PI / 2 + lado, 0.21 * e, 0.052 * e);
    if (i === n - 1) hoja(px, py, a - Math.PI / 2, 0.21 * e, 0.05 * e);
  }
});
const bayas = (hasta: number) => espejo((x) => {
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 - RAMA.desde - ((hasta - RAMA.desde) * (i + 0.5)) / 10; punto(x, Math.cos(a) * RAMA.r, RAMA.y + Math.sin(a) * RAMA.r, 0.026); }
});
const alas = (que: "pluma" | "nervio") => espejo((x) => {
  for (let i = 0; i < 4; i++) {
    const l = 0.6 - i * 0.075, w = 0.062;
    x.save(); x.translate(0.455, -0.1 - i * 0.012); x.rotate(-0.18 - i * 0.3);
    x.beginPath();
    if (que === "pluma") { x.moveTo(0, -w * 0.5); x.quadraticCurveTo(l * 0.6, -w * 1.5, l, -0.01); x.quadraticCurveTo(l * 0.7, w * 1.1, 0, w * 0.7); x.closePath(); x.fill(); }
    else { x.lineWidth = 0.012; x.moveTo(0.02, 0); x.lineTo(l * 0.92, -0.012); x.stroke(); }
    x.restore();
  }
});
const puas: Dibujo = espejo((x) => {
  poligono(x, [[-0.06, -0.6], [0.06, -0.6], [0, -0.88]]);
  poligono(x, [[0.13, -0.56], [0.25, -0.51], [0.25, -0.76]]);
  poligono(x, [[0.31, -0.46], [0.41, -0.36], [0.45, -0.59]]);
});

// ---------------------------------------------------------------------------- placa con la división

const PLACA_Y = 0.87;
const placa = (ex: number, ey: number): Dibujo => (x) => poligono(x, ([[-0.27, -0.105], [0.27, -0.105], [0.33, 0], [0.27, 0.105], [-0.27, 0.105], [-0.33, 0]] as const).map(([a, b]) => [a * ex, PLACA_Y + b * ey]));
/** El número en palos (I, II, III), para no depender de que la letra esté cargada en el worker. */
const palos = (n: number): Dibujo => (x) => {
  for (let i = 0; i < n; i++) {
    const c = (i - (n - 1) / 2) * 0.078;
    x.fillRect(c - 0.019, PLACA_Y - 0.064, 0.038, 0.128);
  }
};

/** Dibuja y hornea el casco de un rango (0 a 18). */
export function hornearCasco(rango: number): Horneado {
  const k = Math.min(6, Math.floor(rango / 3)), l = LIGAS[k]!, P = new Pieza();
  /** 0, 1 o 2: división III, II o I. Espartano va siempre de gala. */
  const v = k === ESPARTANO ? 2 : rango % 3, gala = v === 2;
  const de = <T,>(...a: [T, T, T]) => a[v]!;
  const rug = l.rug * (k === ESPARTANO ? 1 : de(1.45, 1, 0.8));
  const s = k === HIERRO ? 1.08 : k < ORO! ? 0.96 : 0.84, dy = [0, 0.07, 0.1, 0.12, 0.12, 0.14, 0.15][k]!;
  /** Lo que forma parte del casco se dibuja a su tamaño, para dejar sitio a lo de alrededor. */
  const T = (f: Dibujo): Dibujo => (x) => { x.save(); x.translate(0, dy); x.scale(s, s); f(x); x.restore(); };
  const local = (f: (x: number, y: number, d: number, t: number) => number) => (x: number, y: number, d: number, t: number) => f(x / s, (y - dy) / s, d, t);

  // Detrás del casco
  if (k === PLATINO || k === ESPARTANO) for (const [angulo, largo] of k === PLATINO && gala ? [[0.36, 1.08], [0.8, 1.14]] as const : [[0.74, 1.12]] as const)
    P.capa({ d: lanzas("asta", angulo, largo), h: 0.04, b: 0.019, c: "#3B1E16", metal: 0.1, rug: 0.5, base: -0.06 })
      .capa({ d: lanzas("punta", angulo, largo), h: 0.07, b: 0.055, p: "bisel", c: l.adorno, rug: 0.14, base: -0.05 });
  if (k === ORO) {
    const hasta = de(1.2, 1.75, 2.12);
    P.capa({ d: tallo(hasta), h: 0.03, b: 0.01, c: "#C98A1C", rug: 0.2, base: 0 })
      .capa({ d: hojas(hasta, de(6, 9, 11)), h: 0.06, b: 0.045, p: "bisel", c: l.adorno, rug: 0.16, base: 0.01 });
    if (gala) P.capa({ d: bayas(hasta), h: 0.05, b: 0.026, c: "#D4120C", metal: 0.2, rug: 0.12, base: 0.05 });
  }
  if (k === PLATA && gala) P.capa({ d: T(alas("pluma")), h: 0.05, b: 0.035, c: "#E9EEF4", rug: 0.2, base: 0 }).capa({ d: T(alas("nervio")), h: 0.02, b: 0.006, c: "#8D97A5", rug: 0.3 });
  if (k === HIERRO && gala) P.capa({ d: T(puas), h: 0.07, b: 0.05, p: "bisel", c: "#A8A29D", rug: 0.32, base: 0 });
  const penacho = CRESTAS[k]?.[k === ESPARTANO ? 0 : v];
  if (penacho) {
    const [r1, abre, color] = penacho, r0 = k === ORO || k === PLATINO ? 0.46 : 0.44, aro = r0 + 0.1;
    P.capa({
      d: T(cresta(r0, r1, abre)), h: local(crin(0.06)), b: 0.06, c: color, metal: 0, rug: k === PLATINO ? 0.5 : 0.55, base: 0,
      tinte: (x, y) => {
        const a = Math.atan2(y - dy - CORONA * s, x), franja = k === ORO && Math.floor((a + Math.PI / 2) / 0.19 + 0.5) % 2;
        return (0.75 + 0.5 * ruido(a * 26, Math.hypot(x, y) * 3)) * (franja ? 0.035 : 1);
      },
    });
    if (k === PLATINO && gala) P.capa({ d: T(cresta(0.57, 0.8, 1.33)), h: local(crin(0.03)), b: 0.04, c: "#17A79B", metal: 0, rug: 0.5 });
    P.capa({ d: T((x) => { x.lineWidth = 0.07; x.beginPath(); x.arc(0, CORONA, aro, -Math.PI / 2 - abre * 0.99, -Math.PI / 2 + abre * 0.99); x.stroke(); }), h: 0.07, b: 0.03, c: l.adorno, rug: rug * 0.8 });
    if (k > PLATA! || gala) P.capa({ d: T(enArco(aro, abre, (x, a, b) => punto(x, a, b, 0.017))), h: 0.03, b: 0.015, c: l.canto, rug: 0.3 });
  }
  if (k === DIAMANTE) CRISTALES[v]!.map((largo, q) => [largo, q] as const).reverse().forEach(([g, q]) => {
    for (const lado of q ? [-1, 1] : [1]) {
      const w = gala ? 0.92 : 1;
      P.capa({
        d: T((x) => { x.save(); x.translate(0, CORONA); x.rotate(-Math.PI / 2 + lado * q * (gala ? 0.222 : 0.235)); poligono(x, [[0.3, -0.1 * w], [g - 0.2, -0.085 * w], [g, 0], [g - 0.2, 0.085 * w], [0.3, 0.1 * w]]); x.restore(); }),
        h: 0.17, b: 0.08, p: "bisel", c: q % 2 ? l.metal : l.adorno, metal: 0, rug: 0.05, gema: 1, base: 0,
      });
    }
  });

  // El hueco oscuro que se ve por los ojos y, encima, el casco
  const rota = k === HIERRO && v === 0;
  P.capa({ d: T(aparte((x) => { silueta(x); if (rota) mella(x); })), h: 0, b: 0, c: "#070606", metal: 0, rug: 0.9, base: -0.02 });
  if (k === ESPARTANO || (k === DIAMANTE && gala)) P.capa({ d: T(mirada), h: 0, b: 0, c: k === ESPARTANO ? "#FF2A14" : "#5CC4FF", metal: 0, luz: 1 });
  const cristal = k === DIAMANTE;
  /** Pátina de la III y manchas propias del hierro y del bronce. */
  const patina = (x: number, y: number) => (cristal || v > 0 ? 1 : 0.5 + 0.55 * ruido(x * 6 + 9, y * 6 + 4))
    * (k === HIERRO ? 0.6 + 0.65 * ruido(x * 7 + 3, y * 7) : k === BRONCE ? 0.8 + 0.32 * ruido(x * 4, y * 4) : 1);
  P.capa({
    d: T(cara(rota)), h: local((x, y, _d, t) => boveda(x, y, t) * s + (cristal ? facetas(x, y) : 0)), b: 0.035,
    c: rota ? "#8A7566" : l.metal, metal: cristal ? 0 : 1, rug, gema: cristal ? 1 : 0, base: 0.06, tinte: patina,
  });
  if (k === HIERRO) P.relieve(martillo(9, de(0.03, 0.022, 0.012)));
  if (k === BRONCE) P.relieve(martillo(13, de(0.02, 0.012, 0.007)));

  // Adornos
  const adorno = cristal ? "#F2FAFF" : k === HIERRO ? "#C4BEB8" : l.adorno;
  const tajos = k === HIERRO ? TAJOS.slice(0, de(7, 3, 0)) : k < ORO! && v === 0 ? TAJOS.slice(5 - k, 7 - k) : [];
  if (tajos.length) P.capa({ d: T((x) => { x.lineWidth = 0.02; for (const [a, b, c, d] of tajos) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); } }), h: -0.035, b: 0.009, c: k ? l.canto : "#C9C3BC", rug: 0.3 });
  P.capa({ d: T(ceja((k ? 0.04 : 0.03) * de(0.85, 1, 1.25))), h: (k ? 0.045 : 0.03) * de(0.8, 1, 1.2), b: 0.02, c: adorno, rug: rug * 0.8 });
  if (k >= PLATA! || gala || (k === BRONCE && v === 1))
    P.capa({ d: T(aparte((x) => { cara(rota)(x); x.globalCompositeOperation = "source-in"; borde(gala && k !== ESPARTANO ? 0.042 : 0.032)(x); })), h: 0.025, b: 0.014, c: adorno, rug: rug * 0.7 });
  if (k < PLATA! && gala) P.capa({ d: T(espejo((x) => { for (const [a, b] of REMACHES) punto(x, a, b, 0.024); })), h: 0.035, b: 0.024, c: k ? "#FFD2A0" : "#D8D2CB", rug: 0.2 });
  const grabado = k === ESPARTANO || ((k === ORO || k === PLATINO) && v > 0) || ((k === BRONCE || k === PLATA) && gala);
  if (grabado) P.capa({ d: T(volutas(k > BRONCE!)), h: k === ESPARTANO ? 0.028 : 0.03, b: 0.01, c: adorno, rug: 0.1 });

  // Frente: rombo de metal o gema
  const gema = k === ESPARTANO ? "#FF1E10" : gala ? GEMAS[k] : undefined, engaste = gema && k !== ESPARTANO;
  if (engaste) P.capa({ d: T(rombo(0.25, 0.25, 0.085)), h: 0.035, b: 0.02, c: adorno, rug: 0.1 });
  if (gema || k === ORO || ((k === PLATA || k === PLATINO) && v > 0))
    P.capa({ d: T(rombo(engaste ? 0.198 : 0.18, 0.2, engaste ? 0.061 : 0.045)), h: 0.045, b: 0.03, p: "bisel", c: gema ?? adorno, metal: gema ? 0 : 1, rug: 0.08, luz: gema ? 0.3 : 0 });

  if (k !== ESPARTANO) P.capa({ d: placa(1, 1), h: 0.06, b: 0.022, c: cristal ? "#BFE2FF" : l.adorno, rug: rug * 0.8, base: 0.3 })
    .capa({ d: placa(0.88, 0.74), h: -0.022, b: 0.01, c: cristal ? "#0E2C55" : k === HIERRO ? "#2B2928" : l.canto, rug: 0.4 })
    .capa({ d: palos(3 - v), h: 0.035, b: 0.012, p: "bisel", c: cristal ? "#E9F7FF" : l.adorno, rug: 0.1 });
  return P.hornear(l.canto, [...l.ambiente], cristal);
}
