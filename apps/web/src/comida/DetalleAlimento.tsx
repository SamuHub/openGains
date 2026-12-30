import { type Nutrientes, numero } from "@opengains/core";
import { type ReactNode, useState } from "react";
import { Hoja } from "../ui/Hoja";

export interface FichaAlimento {
  nombre: string;
  detalle?: string | null;
  imagen?: string | null;
  /** Valores por 100 g (para lo guardado, los de su instantánea). */
  por100: Nutrientes;
  fibra100?: number | null;
  azucares100?: number | null;
  /** Cantidad elegida, si la hay, para compararla con la base de 100 g. */
  gramos?: number | null;
  /** Ración o porciones conocidas («1 filete (120 g)»). */
  porciones?: string[];
}

const FILAS: [keyof Nutrientes, string, string, string][] = [
  ["kcal", "Calorías", "kcal", ""],
  ["proteina", "Proteína", "g", "macro-proteina"],
  ["hidratos", "Carbohidratos", "g", "macro-carbos"],
  ["grasa", "Grasa", "g", "macro-grasa"],
];

/** Ficha de un alimento, solo de lectura: por 100 g y, si hay cantidad, para esa cantidad. */
export function DetalleAlimento({ ficha, onCerrar, children }: { ficha: FichaAlimento | null; onCerrar: () => void; children?: ReactNode }) {
  const f = ficha;
  const g = f?.gramos && f.gramos > 0 ? f.gramos : null;
  const kcal = f ? (g ? (f.por100.kcal * g) / 100 : f.por100.kcal) : 0;
  const macro = (k: keyof Nutrientes) => numero(f && g ? (f.por100[k] * g) / 100 : 0, 1);
  return (
    <Hoja abierta={!!f} onCerrar={onCerrar} titulo={f?.nombre ?? "Alimento"} conCerrar className="hoja-ficha">
      {f && (
        <div className="ficha-alimento">
          <div className="ficha-banda"><Miniatura imagen={f.imagen} nombre={f.nombre} grande /></div>
          {f.detalle && <p className="sec ficha-detalle">{f.detalle}</p>}
          <p className="ficha-kcal"><b className="num">{numero(kcal, 0)}</b> kcal<span className="sec">{g ? ` en ${numero(g, 1)} g` : " por 100 g"}</span></p>
          {g && <p className="ficha-macros num">
            <span>Proteína <b>{macro("proteina")} g</b></span>
            <span>Carbohidratos <b>{macro("hidratos")} g</b></span>
            <span>Grasa <b>{macro("grasa")} g</b></span>
          </p>}
          <table className="ficha-tabla">
            <thead>
              <tr><th scope="col"><span className="solo-lector">Nutriente</span></th><th scope="col">100 g</th>{g && <th scope="col">{numero(g, 1)} g</th>}</tr>
            </thead>
            <tbody>
              {FILAS.map(([k, nombre, u, clase]) => (
                <tr key={k} className={clase}>
                  <th scope="row">{nombre}</th>
                  <td className="num">{numero(f.por100[k], k === "kcal" ? 0 : 1)} {u}</td>
                  {g && <td className="num">{numero((f.por100[k] * g) / 100, k === "kcal" ? 0 : 1)} {u}</td>}
                </tr>
              ))}
              {f.fibra100 != null && <tr><th scope="row">Fibra</th><td className="num">{numero(f.fibra100, 1)} g</td>{g && <td className="num">{numero((f.fibra100 * g) / 100, 1)} g</td>}</tr>}
              {f.azucares100 != null && <tr><th scope="row">Azúcares</th><td className="num">{numero(f.azucares100, 1)} g</td>{g && <td className="num">{numero((f.azucares100 * g) / 100, 1)} g</td>}</tr>}
            </tbody>
          </table>
          {f.porciones && f.porciones.length > 0 && <p className="sec ficha-porciones">{f.porciones.join(" · ")}</p>}
          {children}
        </div>
      )}
    </Hoja>
  );
}

/** Foto del alimento o, si no hay o no carga, su inicial. */
export function Miniatura({ imagen, nombre, grande = false }: { imagen?: string | null; nombre: string; grande?: boolean }) {
  const [fallo, setFallo] = useState(false);
  return imagen && !fallo
    ? <img className={`miniatura${grande ? " grande" : ""}`} src={imagen} alt="" loading="lazy" decoding="async" onError={() => setFallo(true)} />
    : <span className={`miniatura sin-foto${grande ? " grande" : ""}`} aria-hidden="true">{nombre.trim().charAt(0).toUpperCase()}</span>;
}
