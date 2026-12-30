/**
 * Relieve de las insignias: cada pieza se dibuja en plano, se convierte en alturas con su bisel y de ahí salen las
 * normales y la sombra de los huecos que usa la luz (luz.ts). Es puro cálculo: se hace en un worker (taller.worker.ts).
 */
export const LADO = 512;
const N = LADO, INFINITO = 1e20;

export type Lienzo = OffscreenCanvasRenderingContext2D;
export type Dibujo = (x: Lienzo) => void;
type Altura = (x: number, y: number, borde: number, bisel: number) => number;
type Color = [number, number, number];

export interface Capa {
  d: Dibujo;
  /** Altura, fija o según el punto. */
  h?: number | Altura;
  /** Ancho del bisel y su perfil. */
  b?: number; p?: keyof typeof PERFIL;
  c: string; metal?: number; rug?: number; gema?: number; luz?: number;
  /** Tapa lo de debajo y empieza a esta altura; sin ella, se suma a lo que haya. */
  base?: number | null;
  tinte?: (x: number, y: number) => number;
}

/** Lo que necesita la luz para pintar una insignia. */
export interface Horneado {
  nor: Float32Array; sup: Uint8Array; mat: Uint8Array;
  canto: Color; ambiente: Color; frio: boolean;
}

const PERFIL = {
  bisel: (t: number) => t,
  redondo: (t: number) => Math.sqrt(1 - (1 - t) ** 2),
};

export const lineal = (hex: string) => [1, 3, 5].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2) as Color;

export function lienzo(lado = N): Lienzo {
  const x = new OffscreenCanvas(lado, lado).getContext("2d", { willReadFrequently: true });
  if (!x) throw new Error("Sin lienzo 2D");
  return x;
}

/** Distancia exacta al borde en una dimensión (Felzenszwalb y Huttenlocher). */
function distancia1d(f: Float64Array, o: number, s: number, v: Uint16Array, z: Float64Array, g: Float64Array) {
  v[0] = 0; z[0] = -INFINITO; z[1] = INFINITO; g[0] = f[o]!;
  for (let q = 1, k = 0; q < N; q++) {
    g[q] = f[o + q * s]!;
    const q2 = q * q;
    do {
      const r = v[k]!, x = (g[q]! - g[r]! + q2 - r * r) / (q - r) / 2;
      if (x > z[k]!) { k++; v[k] = q; z[k] = x; z[k + 1] = INFINITO; break; }
    } while (--k > -1);
    if (k < 0) { k = 0; v[0] = q; z[0] = -INFINITO; z[1] = INFINITO; }
  }
  for (let q = 0, k = 0; q < N; q++) {
    while (z[k + 1]! < q) k++;
    const r = v[k]!;
    f[o + q * s] = g[r]! + (q - r) * (q - r);
  }
}

/** Distancia de cada punto al borde de la figura, hacia dentro y en las unidades del dibujo (de −1 a 1). */
function haciaDentro(alfa: Float32Array): Float32Array {
  const f = new Float64Array(N * N), v = new Uint16Array(N + 1), z = new Float64Array(N + 2), g = new Float64Array(N + 1);
  for (let i = 0; i < f.length; i++) { const a = alfa[i]!; f[i] = a <= 0 ? 0 : a >= 1 ? INFINITO : Math.max(0, a - 0.5) ** 2; }
  for (let x = 0; x < N; x++) distancia1d(f, x, N, v, z, g);
  for (let y = 0; y < N; y++) distancia1d(f, y * N, 1, v, z, g);
  return Float32Array.from(f, (d) => (Math.sqrt(d) * 2) / N);
}

/** Desenfoque de media móvil, dos pasadas por eje. */
function borroso(alturas: Float32Array, r: number): Float32Array {
  let a = Float32Array.from(alturas), b = new Float32Array(alturas.length);
  for (let v = 0; v < 2; v++) for (const [s, t] of [[1, N], [N, 1]] as const) {
    for (let l = 0; l < N; l++) {
      const o = l * t;
      let m = 0;
      for (let k = -r; k <= r; k++) m += a[o + Math.min(N - 1, Math.max(0, k)) * s]!;
      for (let k = 0; k < N; k++) {
        b[o + k * s] = m / (2 * r + 1);
        m += a[o + Math.min(N - 1, k + r + 1) * s]! - a[o + Math.max(0, k - r) * s]!;
      }
    }
    [a, b] = [b, a];
  }
  return a;
}

const enX = (i: number) => (((i % N) + 0.5) * 2) / N - 1;
const enY = (i: number) => ((Math.floor(i / N) + 0.5) * 2) / N - 1;

export class Pieza {
  private readonly alturas = new Float32Array(N * N);
  private readonly mascara = new Float32Array(N * N);
  private readonly color = new Float32Array(N * N * 3);
  private readonly materia = new Float32Array(N * N * 4); // metal, rugosidad, gema, luz propia
  private readonly x = lienzo();

  capa({ d, h = 0.05, b = 0.03, p = "redondo", c, metal = 1, rug = 0.25, gema = 0, luz = 0, base = null, tinte }: Capa): this {
    const { x, alturas: H, mascara: M, color, materia } = this;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, N, N);
    x.setTransform(N / 2, 0, 0, N / 2, N / 2, N / 2);
    x.fillStyle = x.strokeStyle = "#fff";
    x.lineJoin = "miter";
    x.lineCap = "butt";
    d(x);
    const px = x.getImageData(0, 0, N, N).data;
    const A = new Float32Array(N * N);
    for (let i = 0; i < A.length; i++) A[i] = px[i * 4 + 3]! / 255;
    const D = haciaDentro(A), rgb = lineal(c), m = [metal, rug, gema, luz];
    for (let i = 0; i < A.length; i++) {
      const a = A[i]!;
      if (!a) continue;
      const X = enX(i), Y = enY(i), t = b ? PERFIL[p](Math.min(1, D[i]! / b)) : 1;
      const alt = typeof h === "function" ? h(X, Y, D[i]!, t) : h * t;
      H[i] = base === null ? H[i]! + alt * a : H[i]! + (base + alt - H[i]!) * a;
      M[i] = Math.max(M[i]!, a);
      const k = tinte ? tinte(X, Y) : 1;
      for (let j = 0; j < 3; j++) color[i * 3 + j] = color[i * 3 + j]! + (rgb[j]! * k - color[i * 3 + j]!) * a;
      for (let j = 0; j < 4; j++) materia[i * 4 + j] = materia[i * 4 + j]! + (m[j]! - materia[i * 4 + j]!) * a;
    }
    return this;
  }

  /** Suma un relieve a todo lo ya puesto (golpes de martillo). */
  relieve(f: (x: number, y: number) => number): this {
    for (let i = 0; i < this.alturas.length; i++) if (this.mascara[i]) this.alturas[i] = this.alturas[i]! + f(enX(i), enY(i));
    return this;
  }

  hornear(canto: string, ambiente: Color, frio: boolean): Horneado {
    const { alturas: H, mascara: M } = this, S = borroso(H, 1), cerca = borroso(H, 7), lejos = borroso(H, 22), e = N / 4;
    const nor = new Float32Array(N * N * 4), sup = new Uint8Array(N * N * 4), mat = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, s = (q: number) => (M[q]! > 0.5 ? S[q]! : S[i]!);
      const nx = -(s(x < N - 1 ? i + 1 : i) - s(x ? i - 1 : i)) * e, ny = (s(y < N - 1 ? i + N : i) - s(y ? i - N : i)) * e;
      const l = 1 / Math.hypot(nx, ny, 1);
      const hueco = 1 - 5 * Math.max(0, cerca[i]! - H[i]!) - 1.6 * Math.max(0, lejos[i]! - H[i]!);
      nor.set([nx * l, ny * l, Math.min(1, Math.max(0.12, hueco)), Math.min(1, Math.max(0, H[i]! - cerca[i]!) * 14)], i * 4);
      for (let j = 0; j < 3; j++) sup[i * 4 + j] = Math.round(255 * Math.sqrt(Math.min(1, this.color[i * 3 + j]!)));
      sup[i * 4 + 3] = Math.round(255 * M[i]!);
      for (let j = 0; j < 4; j++) mat[i * 4 + j] = Math.round(255 * Math.min(1, this.materia[i * 4 + j]!));
    }
    return { nor, sup, mat, canto: lineal(canto), ambiente, frio };
  }
}
