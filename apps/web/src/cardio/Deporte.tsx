import {
  crearActividadManual, DEPORTES_ELEGIBLES, DEPORTES_MANUALES, fechaLocal, gastoDeporte, musculosDeDeportes, NOMBRE_INTENSIDAD, numero, tieneDetalle,
  uuidv7,
  type DeporteManual, type DetalleDeporte, type Intensidad,
} from "@opengains/core";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { db } from "../db/db";
import { useEstado } from "../estado";
import { sincronizar } from "../sync/sync";
import { Cuerpo, regionesDeDeportes } from "../ui/Cuerpo";
import { Icono } from "../ui/Icono";
import { Opciones } from "../ui/Opciones";
import { Segmentado } from "../ui/Segmentado";
import { useVolver } from "../ui/volver";
import { EditorDetalle } from "./Detalles";
import { ICONO_DEPORTE } from "./formato";

// En el mosaico, «Otras actividades» se queda en «Otra» para que quepa.
const DEPORTES = DEPORTES_ELEGIBLES.map((d) => [d, d === "otro" ? "Otra" : DEPORTES_MANUALES[d].nombre, ICONO_DEPORTE[d]] as const);
const INTENSIDADES = ([1, 2, 3] as const).map((i) => [String(i) as "1" | "2" | "3", NOMBRE_INTENSIDAD[i]] as const);

/** Lo que se escribe de una actividad a mano, al registrarla y al editarla. */
export interface ValoresDeporte { minutos: string; intensidad: Intensidad; dia: string; nombre: string; kcal: string }

const numeroEscrito = (t: string) => Number(t.replace(",", "."));

/** ¿Se puede guardar? Minutos de 1 a 24 h, día no futuro y, en «Otra», nombre y kcal. */
export function valoresValidos(deporte: DeporteManual, v: ValoresDeporte, hoy: string) {
  const min = numeroEscrito(v.minutos), kcal = numeroEscrito(v.kcal);
  return min > 0 && min <= 24 * 60 && !!v.dia && v.dia <= hoy
    && (deporte !== "otro" || (!!v.nombre.trim() && kcal >= 0 && kcal <= 20000 && v.kcal.trim() !== ""));
}

/** Campos comunes del registro y de la edición: en «Otra», nombre y kcal; en el resto, intensidad. */
export function CamposDeporte({ deporte, valores: v, onCambiar, hoy }: {
  deporte: DeporteManual; valores: ValoresDeporte; onCambiar: (v: ValoresDeporte) => void; hoy: string;
}) {
  const poner = (p: Partial<ValoresDeporte>) => onCambiar({ ...v, ...p });
  const otro = deporte === "otro";
  return (
    <>
      {otro && (
        <label className="campo">Nombre
          <input className="entrada" value={v.nombre} maxLength={60} placeholder="Remo, yoga, senderismo…" autoComplete="off"
            onChange={(e) => poner({ nombre: e.target.value })} />
        </label>
      )}
      <div className="campo">
        <label htmlFor="deporte-minutos">Minutos</label>
        <input id="deporte-minutos" className="entrada num" inputMode="numeric" value={v.minutos}
          onChange={(e) => poner({ minutos: e.target.value.replace(/[^\d,.]/g, "") })} />
        <div className="chips chips-info">
          {DEPORTES_MANUALES[deporte].minutos.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={String(m) === v.minutos} onClick={() => poner({ minutos: String(m) })}>{m} min</button>
          ))}
        </div>
      </div>
      {otro ? (
        <label className="campo">Kcal quemadas
          <input className="entrada num" inputMode="numeric" value={v.kcal} placeholder="Las de tu reloj o tu otra app"
            onChange={(e) => poner({ kcal: e.target.value.replace(/[^\d]/g, "") })} />
        </label>
      ) : (
        <div className="campo">
          <span id="deporte-intensidad">Intensidad</span>
          <Segmentado opciones={INTENSIDADES} valor={String(v.intensidad) as "1" | "2" | "3"} onElegir={(i) => poner({ intensidad: Number(i) as Intensidad })}
            etiquetadoPor="deporte-intensidad" />
        </div>
      )}
      <label className="campo">Día
        <input type="date" className="entrada" value={v.dia} max={hoy} onChange={(e) => poner({ dia: e.target.value })} />
      </label>
    </>
  );
}

/**
 * Registrar un deporte sin GPS: deporte, minutos, intensidad y día, y en escalada y fútbol sus detalles,
 * opcionales. Gasto y músculos son orientativos. Es la casilla «Actividad» del «+», así que arriba está salir a
 * correr con GPS.
 */
export function Deporte() {
  const { perfilId, ajustes, catalogo } = useEstado();
  const nav = useNavigate();
  const volver = useVolver("/cardio");
  const hoy = fechaLocal();
  const [deporte, setDeporte] = useState<DeporteManual>("futbol");
  const [valores, setValores] = useState<ValoresDeporte>({ minutos: String(DEPORTES_MANUALES.futbol.minutos[0]), intensidad: 2, dia: hoy, nombre: "", kcal: "" });
  const { minutos, intensidad, dia } = valores;
  const [detalle, setDetalle] = useState<DetalleDeporte | undefined>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const ficha = DEPORTES_MANUALES[deporte];
  const min = numeroEscrito(minutos);
  const valido = valoresValidos(deporte, valores, hoy);
  const otro = deporte === "otro";
  const kcal = ajustes.pesoCorporal && valido && !otro ? gastoDeporte(deporte, intensidad, min, ajustes.pesoCorporal) : null;
  const rayado = regionesDeDeportes(musculosDeDeportes([{ deporte, inicio: 0 }]), catalogo.taxonomia);

  function elegir(d: DeporteManual) {
    setDeporte(d);
    if (d !== deporte) setDetalle(undefined);
    // Si los minutos eran la propuesta del deporte anterior, se cambian por la del nuevo.
    if (minutos === String(ficha.minutos[0])) setValores({ ...valores, minutos: String(DEPORTES_MANUALES[d].minutos[0]) });
  }

  async function guardar() {
    if (!valido || ocupado) return;
    setOcupado(true);
    setError("");
    try {
      const ahora = Date.now();
      // Hoy: termina ahora. Otro día: a las 19:00, la hora más habitual de un partido o de ir al rocódromo.
      const inicio = dia === hoy ? ahora - min * 60_000 : new Date(`${dia}T19:00:00`).getTime();
      const id = uuidv7();
      const libre = otro ? { nota: valores.nombre, kcal: numeroEscrito(valores.kcal) } : {};
      await db.actividades.add(crearActividadManual({ perfilId, deporte, intensidad, inicio, minutos: min, detalle, ...libre }, id, ajustes.pesoCorporal, ahora));
      void sincronizar();
      nav(`/cardio/${id}`, { replace: true });
    } catch {
      setError("No se pudo guardar. Inténtalo de nuevo.");
      setOcupado(false);
    }
  }

  return (
    <main className="pagina deporte">
      <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
      <h1 className="titulo-detalle">{otro ? "Registrar actividad" : "Registrar deporte"}</h1>
      <Link to="/cardio/grabar" replace className="tarjeta deporte-correr">
        <span className="cuadro-icono"><Icono n="ruta" /></span><b>Salir a correr</b><Icono n="flecha" className="mas-flecha" />
      </Link>
      <span id="deporte-elegir" className="solo-lector">Deporte</span>
      <div className="deporte-opciones">
        <Opciones opciones={DEPORTES} valor={deporte} onElegir={elegir} etiquetadoPor="deporte-elegir" />
      </div>
      <div className="form deporte-form">
        <CamposDeporte deporte={deporte} valores={valores} onCambiar={setValores} hoy={hoy} />
        {tieneDetalle(deporte) && <EditorDetalle deporte={deporte} valor={detalle} onCambiar={setDetalle} />}
      </div>
      {!otro && (
        <section className="tarjeta deporte-vista" aria-label="Estimación">
          <Cuerpo deporte={rayado} ancho={56} etiqueta={`Músculos que trabaja: ${ficha.principales.map((m) => catalogo.taxonomia.musculos[m]?.nombre.split(" (")[0]).join(", ")}`} />
          <div>
            <b className="num deporte-kcal">{kcal === null ? "—" : `${numero(kcal, 0)} kcal`}</b>
            <p className="sec">{kcal === null && !ajustes.pesoCorporal ? "Sin peso no se puede estimar el gasto" : "Gasto estimado"}</p>
            <p className="deporte-musculos">{ficha.principales.map((m) => catalogo.taxonomia.musculos[m]?.nombre.split(" (")[0]).join(", ")}</p>
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="btn btn-primario btn-ancho deporte-guardar" disabled={!valido || ocupado} onClick={guardar}>Guardar</button>
    </main>
  );
}
