/**
 * Códigos de barras de alimentos: EAN-8, EAN-13, UPC-A y UPC-E, con el mismo criterio que el servicio de nutrición
 * (apps/nutricion/src/foods/barcodes.py). La cámara puede leer mal un dígito: solo se consulta un código cuyo dígito
 * de control cuadra.
 */

const digitoControl = (cuerpo: string) => {
  let total = 0;
  [...cuerpo].reverse().forEach((d, i) => { total += Number(d) * (i % 2 === 0 ? 3 : 1); });
  return (10 - (total % 10)) % 10;
};

function expandirUpcE(v: string): string | null {
  if (v.length !== 8 || (v[0] !== "0" && v[0] !== "1")) return null;
  const sistema = v[0], p = v.slice(1, 7), control = v[7]!, ultimo = p[5]!;
  let cuerpo: string;
  if ("012".includes(ultimo)) cuerpo = sistema + p.slice(0, 2) + ultimo + "0000" + p.slice(2, 5);
  else if (ultimo === "3") cuerpo = sistema + p.slice(0, 3) + "00000" + p.slice(3, 5);
  else if (ultimo === "4") cuerpo = sistema + p.slice(0, 4) + "00000" + p[4];
  else cuerpo = sistema + p.slice(0, 5) + "0000" + ultimo;
  return cuerpo + control;
}

/** ¿Es un EAN-8, EAN-13, UPC-A o UPC-E con su dígito de control correcto? */
export function codigoValido(texto: string): boolean {
  const v = texto.trim();
  if (!/^\d+$/.test(v) || ![8, 12, 13].includes(v.length)) return false;
  if (digitoControl(v.slice(0, -1)) === Number(v.at(-1))) return true;
  const e = expandirUpcE(v);
  return !!e && digitoControl(e.slice(0, -1)) === Number(e.at(-1));
}

/** Solo los dígitos de lo que se escribe a mano (espacios y guiones fuera). */
export const limpiarCodigo = (texto: string) => texto.replace(/\D/g, "").slice(0, 13);
