import { type GastoDia, numero } from "@opengains/core";
import { motion } from "motion/react";
import { curva, usePrimeraVez } from "../ui/movimiento";

type Parte = { clave: string; nombre: string; kcal: number };

/**
 * Comido frente a gastado: dos barras con la misma escala. La de lo gastado se parte en base (basal y
 * vida diaria), lo andado, el entreno y la actividad, con formas en vez de colores: gris, rayado de tinta, rojo
 * y rayado rojo. A la derecha de la leyenda, el balance de la semana: de lunes a hoy, solo los días con comida.
 */
export function BalanceDia({ comido, gasto, semana }: { comido: number; gasto: GastoDia; semana: { kcal: number } | null }) {
  const partes: Parte[] = [
    { clave: "base", nombre: "Base", kcal: gasto.basal + gasto.vidaDiaria },
    { clave: "andado", nombre: "Andado", kcal: gasto.andar ?? 0 },
    { clave: "entreno", nombre: "Entreno", kcal: gasto.entreno },
    { clave: "actividad", nombre: "Actividad", kcal: gasto.cardio },
  ].filter((p) => p.kcal > 0);
  const escala = Math.max(comido, gasto.total, 1);
  const diferencia = semana ? Math.round(semana.kcal) : null;
  const primera = usePrimeraVez("inicio-balance");
  const entrada = (ancho: number, retraso: number) => ({
    initial: primera ? { clipPath: "inset(0 100% 0 0)" } : false,
    animate: { clipPath: "inset(0 0% 0 0)" },
    transition: { duration: 0.6, ease: curva.salida, delay: primera ? retraso : 0 },
    style: { width: `${(ancho / escala) * 100}%` },
  }) as const;
  const resumen = `Comido ${numero(comido, 0)} kcal; gastado ${numero(gasto.total, 0)} kcal: ${partes.map((p) => `${p.nombre.toLowerCase()} ${numero(p.kcal, 0)}`).join(", ")}.`
    + (diferencia === null ? "" : ` Balance de la semana: ${diferencia > 0 ? "+" : diferencia < 0 ? "−" : ""}${numero(Math.abs(diferencia), 0)} kcal.`);

  return (
    <div className="balance" role="img" aria-label={resumen}>
      <div className="balance-fila">
        <span className="balance-nombre">Comido</span>
        <span className="balance-pista"><motion.span className="balance-barra balance-comido" {...entrada(comido, 0.15)} /></span>
        <span className="num">{numero(comido, 0)}</span>
      </div>
      <div className="balance-fila">
        <span className="balance-nombre">Gastado</span>
        <span className="balance-pista">
          <motion.span className="balance-barra balance-partes" {...entrada(gasto.total, 0.25)}>
            {partes.map((p) => <i key={p.clave} className={`balance-${p.clave}`} style={{ flexGrow: p.kcal }} />)}
          </motion.span>
        </span>
        <span className="num">{numero(gasto.total, 0)}</span>
      </div>
      <div className="balance-pie">
        <ul className="balance-leyenda" aria-hidden="true">
          {partes.map((p) => <li key={p.clave}><i className={`balance-${p.clave}`} />{p.nombre}</li>)}
        </ul>
        {diferencia !== null && (
          <span className="balance-semana" aria-hidden="true">
            <span className="balance-semana-nombre">Semana</span>
            <b className="num balance-diferencia">{diferencia === 0 ? "En equilibrio" : `${diferencia > 0 ? "+" : "−"}${numero(Math.abs(diferencia), 0)} kcal`}</b>
          </span>
        )}
      </div>
    </div>
  );
}
