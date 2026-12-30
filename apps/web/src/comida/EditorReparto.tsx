import { type CampoReparto, cambiarPorKilo, cambiarReparto, descuadre, numero, porKiloDeReparto, type Reparto, validarReparto } from "@opengains/core";
import { useId, useState } from "react";

const MACROS: [CampoReparto, string, string][] = [
  ["proteina", "Proteína", "proteina"],
  ["hidratos", "Carbohidratos", "carbos"],
  ["grasa", "Grasa", "grasa"],
];

/**
 * Calorías, macros y fibra del plan. En un plan calculado se mantiene la cuadratura (calorías, proteína o grasa
 * recalculan los hidratos; los hidratos, las calorías). En la vía manual cada número es independiente y, si no
 * cuadran, se informa sin impedir guardar. Con el peso real, la proteína también se escribe en g/kg.
 */
export function EditorReparto({ reparto, calculado, onCambiar, pesoKg = null }: {
  reparto: Reparto; calculado: boolean; onCambiar: (r: Reparto) => void; pesoKg?: number | null;
}) {
  const id = useId();
  // Lo que se teclea en g/kg se conserva mientras se escribe; si cambian los gramos, se vuelve a derivar.
  const [porKilo, setPorKilo] = useState<string | null>(null);
  const cambiar = (campo: CampoReparto, valor: string) => {
    if (campo === "proteina") setPorKilo(null);
    onCambiar(cambiarReparto(reparto, campo, valor, calculado));
  };
  const v = validarReparto(reparto, calculado);
  const negativo = !v.ok && v.error.startsWith("Las proteínas y grasas");
  const dif = v.ok && !calculado ? descuadre(v.objetivos) : null;

  const campo = (c: CampoReparto, etiqueta: string, unidad: string, clase = "", decimal = true) => (
    <div className={`reparto-fila ${clase}`}>
      <label htmlFor={`${id}-${c}`}>{etiqueta}</label>
      <span className="reparto-valor">
        <input id={`${id}-${c}`} name={c} className="reparto-entrada num" inputMode={decimal ? "decimal" : "numeric"} autoComplete="off" enterKeyHint="done"
          value={reparto[c]} placeholder="–" onChange={(e) => cambiar(c, e.target.value)} aria-invalid={c === "hidratos" && negativo ? true : undefined} />
        <span className="unidad">{unidad}</span>
      </span>
    </div>
  );

  return (
    <div className="reparto">
      {campo("calorias", "Calorías", "kcal", "reparto-calorias", false)}
      {MACROS.map(([c, etiqueta, clase]) => (
        <div key={c}>
          {campo(c, etiqueta, "g", `reparto-macro macro-${clase}`)}
          {c === "proteina" && pesoKg !== null && pesoKg > 0 && (
            <div className="reparto-fila reparto-porkilo">
              <label htmlFor={`${id}-porkilo`}>Por kilo <span className="sec num">· {numero(pesoKg, 1)} kg</span></label>
              <span className="reparto-valor">
                <input id={`${id}-porkilo`} name="porkilo" className="reparto-entrada num" inputMode="decimal" autoComplete="off" enterKeyHint="done"
                  value={porKilo ?? porKiloDeReparto(reparto, pesoKg)} placeholder="–"
                  onChange={(e) => { setPorKilo(e.target.value); onCambiar(cambiarPorKilo(reparto, e.target.value, pesoKg, calculado)); }} />
                <span className="unidad">g/kg</span>
              </span>
            </div>
          )}
        </div>
      ))}
      {campo("fibra", "Fibra", "g", "reparto-fibra")}
      {negativo && <p className="reparto-aviso error" role="alert">{(v as { error: string }).error}</p>}
      {dif !== null && v.ok && (
        <p className="reparto-aviso sec">Tus macros suman unas {numero(v.objetivos.calories - dif, 0)} kcal. Puedes guardarlos así.</p>
      )}
    </div>
  );
}
