const num1 = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const entero = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: true });

/** 62.5 → «62,5»; 6240 → «6.240» (con separador de miles también en 4 cifras). */
export function numero(n: number, decimales = 2): string {
  if (!Number.isFinite(n)) return "–";
  const r = Math.round(n * 10 ** decimales) / 10 ** decimales;
  const f = decimales === 0 || Number.isInteger(r) ? entero : num1;
  const s = f.format(r);
  // es-ES no agrupa números de 4 cifras; lo forzamos para que «6.240 kg» se lea igual siempre.
  return /^\d{4}(,|$)/.test(s) ? s.replace(/^(\d)(\d{3})/, "$1.$2") : s;
}

export const kg = (n: number) => `${numero(n)} kg`;

/** 95 → «1:35»; 3725 → «1:02:05». */
export function duracion(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

/** Duración larga para resúmenes: «1 h 05 min», «42 min». */
export function duracionLarga(seg: number): string {
  const min = Math.round(seg / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

/** Interpreta lo que escribe el usuario: admite coma o punto decimal. */
export function parsear(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (t === "" || t === ".") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
