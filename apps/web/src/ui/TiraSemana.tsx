import { fechaLocal, semanaDe } from "@opengains/core";
import type { ReactNode } from "react";

const INICIALES = ["l", "m", "x", "j", "v", "s", "d"];

interface MarcaDia {
  descripcion: string;
  contenido?: ReactNode;
  clase?: string;
}

interface Props {
  fecha: string;
  etiqueta: string;
  elegido?: string;
  elegir?: (dia: string) => void;
  marca?: (dia: string) => MarcaDia | undefined;
}

export function TiraSemana({ fecha, etiqueta, elegido, elegir, marca }: Props) {
  const hoy = fechaLocal();
  return (
    <ol className="tira-semana" role="list" aria-label={etiqueta}>
      {semanaDe(fecha).map((dia, i) => {
        const m = marca?.(dia);
        const nombre = new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", {
          weekday: "long", day: "numeric", month: "long",
          year: dia.slice(0, 4) === hoy.slice(0, 4) ? undefined : "numeric",
        });
        const atributos = {
          className: `tira-semana-dia${m?.clase ? ` ${m.clase}` : ""}`,
          "aria-label": m ? `${nombre}, ${m.descripcion}` : nombre,
          "aria-current": dia === hoy ? "date" as const : undefined,
          "data-elegido": dia === elegido || undefined,
        };
        const contenido = (
          <>
            <small aria-hidden="true">{INICIALES[i]}</small>
            <b className="num" aria-hidden="true">{Number(dia.slice(8))}</b>
            <span className="tira-semana-marca" aria-hidden="true">{m?.contenido}</span>
          </>
        );
        return elegir ? (
          <li key={dia}>
            <button {...atributos} type="button" disabled={dia > hoy}
              aria-pressed={elegido === undefined ? undefined : dia === elegido} onClick={() => elegir(dia)}>
              {contenido}
            </button>
          </li>
        ) : (
          <li key={dia} {...atributos}>{contenido}</li>
        );
      })}
    </ol>
  );
}
