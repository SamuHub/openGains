import { numero } from "@opengains/core";
import { BarraCrece } from "../ui/BarraCrece";
import { CifraRueda } from "../ui/Cifra";

export interface Totales { calories: number; protein: number; carbohydrates: number; fat: number }
export interface Objetivos { calorias: number; proteina: number; carbos: number; grasa: number }

const kcal = (v: number) => `${numero(Math.abs(v), 0)} kcal`;

/** «Te quedan N kcal» con la cifra en rojo (o «Te pasas N kcal»); sin objetivo, solo lo consumido. */
export function Quedan({ totales, objetivo, className = "" }: { totales: Totales; objetivo: number | null; className?: string }) {
  const quedan = objetivo ? Math.round(objetivo - totales.calories) : null;
  return (
    <p className={`quedan ${className}`}>
      {quedan === null ? <strong><CifraRueda valor={totales.calories} formato={kcal} /></strong>
        : <>{quedan >= 0 ? "Te quedan " : "Te pasas "}<strong><CifraRueda valor={quedan} formato={kcal} /></strong></>}
    </p>
  );
}

/** Tres barras de macros con su tono y «x / y g». `clave` distingue la animación de la primera vez. */
export function BarrasMacros({ totales: t, objetivos: o, clave }: { totales: Totales; objetivos: Objetivos | null; clave: string }) {
  const macros = [
    { clave: "proteina", nombre: "Proteína", valor: t.protein, objetivo: o?.proteina ?? null },
    { clave: "carbos", nombre: "Carbohidratos", valor: t.carbohydrates, objetivo: o?.carbos ?? null },
    { clave: "grasa", nombre: "Grasa", valor: t.fat, objetivo: o?.grasa ?? null },
  ] as const;
  return (
    <div className="macros-barras">
      {macros.map((m) => (
        <div key={m.clave} className={`macro-barra macro-${m.clave}`}>
          <span className="macro-barra-nombre">{m.nombre}</span>
          <span className="macro-barra-pista" aria-hidden="true"><BarraCrece valor={m.objetivo ? m.valor / m.objetivo : 0} clave={`${clave}-${m.clave}`} /></span>
          <span className="num">{numero(m.valor, 0)}{m.objetivo ? ` / ${numero(m.objetivo, 0)}` : ""} g</span>
        </div>
      ))}
    </div>
  );
}
