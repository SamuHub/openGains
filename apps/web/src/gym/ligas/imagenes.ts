import { hornearCasco } from "./cascos";
import { crearLuz } from "./luz";

/** Solo para scripts/cascos.py: pinta los 19 cascos quietos, que la app enseña como imágenes en las listas. */
export function pintarCascos(lado: number, calidad: number): string[] {
  const grande = Object.assign(document.createElement("canvas"), { width: lado * 2, height: lado * 2 });
  const luz = crearLuz(grande);
  if (!luz) throw new Error("Sin WebGL 2");
  return Array.from({ length: 19 }, (_, rango) => {
    luz.pintar(luz.subir(hornearCasco(rango)), {});
    const c = Object.assign(document.createElement("canvas"), { width: lado, height: lado }), x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(grande, 0, 0, lado, lado);
    return c.toDataURL("image/webp", calidad);
  });
}
