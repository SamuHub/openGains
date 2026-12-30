import {
  bloquesSesion, colorMaximo, COLORES_ESCALADA, limpiarDetalle, NOMBRE_FORMATO_FUTBOL, NOMBRE_MODO_FUTBOL, NOMBRE_RESULTADO_FUTBOL,
  type Actividad, type ColorEscalada, type DetalleDeporte, type DetalleEscalada, type DetalleFutbol, type FormatoFutbol, type ModoFutbol,
  type ResultadoFutbol,
} from "@opengains/core";
import { useId, useState, type CSSProperties } from "react";
import { db } from "../db/db";
import { sincronizar } from "../sync/sync";
import { ConPunto } from "../ui/Cabecera";
import { Hoja } from "../ui/Hoja";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";

type ConDetalle = "bloque" | "futbol";
const opciones = <T extends string>(nombres: Record<T, string>) => (Object.keys(nombres) as T[]).map((k) => [k, nombres[k]] as const);
const MODOS = opciones(NOMBRE_MODO_FUTBOL);
// En orden explícito: las claves «7» y «11» saldrían antes que «sala» con Object.keys.
const FORMATOS = (["sala", "7", "11"] as const).map((k) => [k, NOMBRE_FORMATO_FUTBOL[k]] as const);
const RESULTADOS = opciones(NOMBRE_RESULTADO_FUTBOL);
const COLOR = new Map(COLORES_ESCALADA.map((c) => [c.color, c]));

/** Muestra redonda del color de una presa (DESIGN §2: es un dato, siempre con borde). */
export function Presa({ color }: { color: ColorEscalada }) {
  return <span className="presa-muestra" aria-hidden="true" style={{ "--presa": `var(--presa-${color})` } as CSSProperties} />;
}

/** Restar, número y sumar, con objetivos de 44 px. */
function Contador({ valor, onCambiar, nombre }: { valor: number; onCambiar: (n: number) => void; nombre: string }) {
  return (
    <span className="detalle-contador">
      <button type="button" className="icono-btn" disabled={!valor} aria-label={`Quitar ${nombre}`} onClick={() => onCambiar(Math.max(0, valor - 1))}><Icono n="menos" /></button>
      <output className="num" aria-live="polite">{valor}</output>
      <button type="button" className="icono-btn" aria-label={`Sumar ${nombre}`} onClick={() => onCambiar(valor + 1)}><Icono n="mas" /></button>
    </span>
  );
}

/** Editor de los detalles de escalada (bloques por color) o de fútbol (tipo, formato, resultado y goles). Todo opcional. */
export function EditorDetalle({ deporte, valor, onCambiar }: { deporte: ConDetalle; valor: DetalleDeporte | undefined; onCambiar: (d: DetalleDeporte) => void }) {
  const id = useId();
  if (deporte === "bloque") {
    const bloques = (valor as DetalleEscalada | undefined)?.bloques ?? {};
    return (
      <fieldset className="campo detalle-editor">
        <legend>Bloques</legend>
        <ul className="detalle-bloques">
          {COLORES_ESCALADA.map(({ color, nombre, grado }) => (
            <li key={color}>
              <Presa color={color} />
              <span className="detalle-bloques-nombre"><b>{nombre}</b><small className="sec">{grado}</small></span>
              <Contador valor={bloques[color] ?? 0} nombre={`un bloque ${nombre.toLowerCase()}`}
                onCambiar={(n) => onCambiar({ bloques: { ...bloques, [color]: n } })} />
            </li>
          ))}
        </ul>
      </fieldset>
    );
  }
  const f = (valor ?? {}) as DetalleFutbol;
  const poner = (cambio: Partial<DetalleFutbol>) => onCambiar({ ...f, ...cambio });
  // Tocar la opción elegida la quita: todo es opcional.
  const alternar = <T extends string>(actual: T | undefined, v: T) => (actual === v ? undefined : v);
  return (
    <div className="detalle-editor">
      <div className="campo">
        <span id={`${id}-modo`}>Tipo</span>
        <Segmentado opciones={MODOS} valor={f.modo ?? null} etiquetadoPor={`${id}-modo`}
          onElegir={(v: ModoFutbol) => { const modo = alternar(f.modo, v); poner({ modo, resultado: modo === "entreno" ? undefined : f.resultado }); }} />
      </div>
      <div className="campo">
        <span id={`${id}-formato`}>Formato</span>
        <Segmentado opciones={FORMATOS} valor={f.formato ?? null} etiquetadoPor={`${id}-formato`}
          onElegir={(v: FormatoFutbol) => poner({ formato: alternar(f.formato, v) })} />
      </div>
      {f.modo !== "entreno" && (
        <div className="campo">
          <span id={`${id}-resultado`}>Resultado</span>
          <Segmentado opciones={RESULTADOS} valor={f.resultado ?? null} etiquetadoPor={`${id}-resultado`}
            onElegir={(v: ResultadoFutbol) => { const resultado = alternar(f.resultado, v); poner({ resultado, modo: resultado ? "partido" : f.modo }); }} />
        </div>
      )}
      <div className="campo detalle-goles">
        <span>Goles</span>
        <Contador valor={f.goles ?? 0} nombre="un gol" onCambiar={(goles) => poner({ goles })} />
      </div>
    </div>
  );
}

/** Detalles en la ficha de la actividad, con su hoja para apuntarlos o cambiarlos. */
export function FichaDetalle({ actividad: a, deporte }: { actividad: Actividad; deporte: ConDetalle }) {
  const [editando, setEditando] = useState<DetalleDeporte | undefined | null>(null);
  const titulo = deporte === "bloque" ? "Bloques" : (a.detalle as DetalleFutbol | undefined)?.modo === "entreno" ? "Entreno" : "Partido";
  const accion = deporte === "bloque" ? "Apuntar bloques" : "Apuntar el partido";

  async function guardar() {
    const detalle = limpiarDetalle(deporte, editando ?? undefined);
    // Dexie borra la propiedad si se pone a undefined.
    await db.actividades.update(a.id, { detalle, actualizado: Date.now() });
    void sincronizar();
    setEditando(null);
  }

  return (
    <section className="tarjeta cardio-modulo" aria-labelledby="actividad-detalle">
      <div className="detalle-cab">
        <h2 className="h2" id="actividad-detalle"><ConPunto texto={titulo} /></h2>
        {a.detalle && <button className="icono-btn" aria-label={`Editar ${titulo.toLowerCase()}`} onClick={() => setEditando(a.detalle)}><Icono n="editar" /></button>}
      </div>
      {a.detalle
        ? deporte === "bloque" ? <VerBloques actividad={a} /> : <VerFutbol detalle={a.detalle as DetalleFutbol} />
        : <button className="btn btn-sec btn-ancho" onClick={() => setEditando(undefined)}><Icono n="mas" />{accion}</button>}
      <Hoja abierta={editando !== null} onCerrar={() => setEditando(null)} titulo={a.detalle ? `Editar ${titulo.toLowerCase()}` : accion} alta={deporte === "bloque"}>
        <EditorDetalle deporte={deporte} valor={editando ?? undefined} onCambiar={setEditando} />
        <button className="btn btn-primario btn-ancho detalle-guardar" onClick={guardar}>Guardar</button>
      </Hoja>
    </section>
  );
}

function VerBloques({ actividad: a }: { actividad: Actividad }) {
  const bloques = (a.detalle as DetalleEscalada).bloques;
  const total = bloquesSesion(a);
  const max = colorMaximo(a);
  const mayor = Math.max(...Object.values(bloques).map((n) => n ?? 0));
  const colores = COLORES_ESCALADA.filter(({ color }) => (bloques[color] ?? 0) > 0).reverse();
  return (
    <>
      <dl className="cardio-cifras cardio-cifras-2">
        <div><dd className="num">{total}</dd><dt>{total === 1 ? "Bloque" : "Bloques"}</dt></div>
        {max && <div><dd className="detalle-maximo"><Presa color={max} />{COLOR.get(max)!.nombre}</dd><dt>Color más difícil</dt></div>}
      </dl>
      <ul className="detalle-barras" aria-label="Bloques por color">
        {colores.map(({ color, nombre, grado }) => (
          <li key={color}>
            <Presa color={color} />
            <span className="detalle-barras-nombre">{nombre} <small className="sec">{grado}</small></span>
            <span className="detalle-carril" aria-hidden="true"><span style={{ width: `${(bloques[color]! / mayor) * 100}%` }} /></span>
            <b className="num">{bloques[color]}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function VerFutbol({ detalle: d }: { detalle: DetalleFutbol }) {
  const filas: [string, string][] = [
    ...(d.formato ? [["Formato", NOMBRE_FORMATO_FUTBOL[d.formato]] as [string, string]] : []),
    ...(d.resultado ? [["Resultado", NOMBRE_RESULTADO_FUTBOL[d.resultado]] as [string, string]] : []),
    ["Goles", String(d.goles ?? 0)],
  ];
  return (
    <dl className="actividad-datos">
      {filas.map(([etiqueta, valor]) => <div key={etiqueta}><dt>{etiqueta}</dt><dd className={etiqueta === "Goles" ? "num" : undefined}>{valor}</dd></div>)}
    </dl>
  );
}
