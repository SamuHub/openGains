import { fechaLocal, type Reparto, ultimoPeso, validarReparto } from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate } from "react-router";
import { consultaNutricion, refrescarNutricion } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import { useAvisos } from "../ui/Avisos";
import { Icono } from "../ui/Icono";
import { EditorReparto } from "./EditorReparto";
import { repartoDe, repartoVacio, useObjetivosHoy, useYo } from "./datos";

const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: iso.slice(0, 4) === fechaLocal().slice(0, 4) ? undefined : "numeric" });

/** La ruta antigua lleva a Comida › Plan. */
export const Objetivos = () => <Navigate to="/comida?ver=plan" replace />;

/**
 * Comida › Plan: objetivos diarios vigentes, que se editan a mano (cada número por su cuenta) y se aplican desde hoy
 * (los días anteriores no cambian), «Revisar mi plan» y los alimentos propios.
 */
export function PlanComida() {
  const yo = useYo();
  const objetivos = useObjetivosHoy(yo.data?.id);
  const medidas = useQuery({ ...consultaNutricion("/weight", { params: { query: { user_id: yo.data?.id ?? "" } } }), enabled: !!yo.data });
  const peso = ultimoPeso(medidas.data)?.kg ?? null;
  const cargando = yo.isPending || (!!yo.data && objetivos.isPending);
  const fallo = yo.error ?? objetivos.error;

  return (
    <section className="objetivos" aria-labelledby="objetivos-titulo">
      <h2 id="objetivos-titulo" className="h2">Objetivos</h2>
      {cargando ? <div aria-busy="true"><span className="solo-lector">Cargando…</span></div>
        : fallo || !yo.data ? (
          <p className="vacio-linea" role="alert"><Icono n="aviso" />{fallo instanceof ErrorNutricion ? fallo.message : "No se han podido cargar."}</p>
        ) : (
          <Formulario key={objetivos.data?.id ?? "nuevo"} uid={yo.data.id} desde={objetivos.data?.effective_from ?? null}
            inicial={objetivos.data ? repartoDe(objetivos.data) : repartoVacio()} pesoKg={peso} />
        )}
      <Link to="/comida/propios" className="fila-enlace">Alimentos propios<Icono n="der" /></Link>
    </section>
  );
}

function Formulario({ uid, desde, inicial, pesoKg }: { uid: string; desde: string | null; inicial: Reparto; pesoKg: number | null }) {
  const avisar = useAvisos();
  const [reparto, setReparto] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cambiado = JSON.stringify(reparto) !== JSON.stringify(inicial);

  const guardar = async () => {
    const v = validarReparto(reparto, false);
    if (!v.ok) { setError(v.error); return; }
    setOcupado(true);
    setError(null);
    try {
      await pedir(nutricion.PUT("/goals", { body: { user_id: uid, effective_from: fechaLocal(), ...v.objetivos } }));
      await refrescarNutricion({ clave: ["nutricion", "goals"] });
      avisar({ texto: "Objetivos guardados desde hoy." });
    } catch (e) {
      setError(e instanceof ErrorNutricion ? e.message : "No se han podido guardar.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void guardar(); }} noValidate>
      {desde && <p className="sec objetivos-desde">Desde el {fechaLarga(desde)}</p>}
      <EditorReparto reparto={reparto} calculado={false} pesoKg={pesoKg} onCambiar={(r) => { setReparto(r); setError(null); }} />
      {error && <p className="plan-error" role="alert">{error}</p>}
      {cambiado && <button className="btn btn-primario btn-ancho objetivos-guardar" type="submit" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar desde hoy"}</button>}
      <Link to="/comida/plan?modo=revisar" className="fila-enlace">Revisar mi plan<Icono n="der" /></Link>
    </form>
  );
}
