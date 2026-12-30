import { basal, fechaLocal, numero, propuestaCorreccion, recalculoPendiente, sumarDias, ultimoPeso } from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRecordatorio } from "../lib/avisos";
import { useDuenoDelMovil } from "../lib/peso";
import { clienteConsultas, consultaNutricion } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import { useAvisos } from "../ui/Avisos";
import { type PerfilGasto, useMantenimiento } from "./gasto";
import { type Perfil, useDiasProgreso, useEstadoPlan, useYo } from "./datos";

/**
 * Plan de calorías con una sola cuenta: cada semana, el día de pesarse, la web mide el gasto medio con lo
 * registrado y lo guarda en nutrición como objetivos desde hoy; con 4 semanas de comidas y pesadas, la báscula propone
 * una corrección que la persona acepta o deja.
 */

const usePesos = (uid: string | undefined) =>
  useQuery({ ...consultaNutricion("/weight", { params: { query: { user_id: uid ?? "" } } }), enabled: !!uid });

/** Medidas del plan para medir el gasto, con el último peso registrado. */
function perfilGasto(perfil: Perfil | null | undefined, kg: number | null): PerfilGasto | null {
  if (!perfil) return null;
  return {
    edad: perfil.age, alturaCm: Number(perfil.height_cm), ecuacion: perfil.equation, vida: perfil.activity,
    entrenosSemana: perfil.trainings_per_week, kg: kg ?? Number(perfil.weight_kg),
  };
}

const conSigno = (n: number) => `${n > 0 ? "+" : "−"}${numero(Math.abs(n), 0)}`;

/** Recalculado de la semana, en segundo plano y para la cuenta del móvil. */
export function RecalculoSemanal() {
  const dueno = useDuenoDelMovil();
  const yo = useYo();
  const estado = useEstadoPlan();
  const { recordatorio } = useRecordatorio();
  const automatico = estado.data?.automatic;
  if (!dueno || !yo.data?.onboarding_complete || !recalculoPendiente(automatico, fechaLocal(), recordatorio.dia)) return null;
  return <Recalcular uid={yo.data.id} perfil={estado.data?.profile} />;
}

function Recalcular({ uid, perfil }: { uid: string; perfil: Perfil | null | undefined }) {
  const avisar = useAvisos();
  const pesos = usePesos(uid);
  const kg = pesos.data ? ultimoPeso(pesos.data)?.kg ?? null : undefined;
  const gasto = useMantenimiento(kg === undefined ? null : perfilGasto(perfil, kg));
  const enviado = useRef(false);
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  useEffect(() => {
    const cambiar = () => setEnLinea(navigator.onLine);
    window.addEventListener("online", cambiar);
    window.addEventListener("offline", cambiar);
    return () => { window.removeEventListener("online", cambiar); window.removeEventListener("offline", cambiar); };
  }, []);

  useEffect(() => {
    if (!gasto || !enLinea || enviado.current) return;
    enviado.current = true;
    const hoy = fechaLocal();
    (async () => {
      const estado = await pedir(nutricion.POST("/onboarding/weekly", { body: { effective_from: hoy, maintenance_calories: Math.round(gasto.kcal) } }));
      const objetivo = await pedir(nutricion.GET("/goals/current", { params: { query: { user_id: uid, day: hoy } } }));
      await clienteConsultas.invalidateQueries({ queryKey: ["nutricion"] });
      if (!objetivo) return;
      const antes = estado.automatic?.weekly?.previous_calories;
      const cambio = antes == null ? 0 : Math.round(Number(objetivo.calories) - Number(antes));
      avisar({ texto: `Objetivo de esta semana: ${numero(Number(objetivo.calories), 0)} kcal${cambio ? ` (${conSigno(cambio)})` : ""}.` });
    })().catch((e) => {
      // Sin conexión se reintenta al volver; un rechazo del servicio (plan a mano, cifra fuera de rango) no.
      if (e instanceof ErrorNutricion && e.sinConexion) enviado.current = false;
    });
  }, [gasto, enLinea, uid, avisar]);
  return null;
}

/** Tarjeta de revisión con la báscula en el día de hoy de Comida; nada si no hay propuesta. */
export function RevisionPlan({ uid }: { uid: string }) {
  const estado = useEstadoPlan();
  const automatico = estado.data?.automatic;
  const perfil = estado.data?.profile;
  if (!automatico?.active || !automatico.weekly || !perfil) return null;
  return <Revision uid={uid} perfil={perfil} mantenimiento={Number(automatico.weekly.maintenance_calories) + automatico.correction_kcal} revisadaEl={automatico.correction_reviewed_on ?? null} />;
}

function Revision({ uid, perfil, mantenimiento, revisadaEl }: { uid: string; perfil: Perfil; mantenimiento: number; revisadaEl: string | null }) {
  const hoy = fechaLocal();
  const dias = useDiasProgreso(uid, 28, sumarDias(hoy, -1));
  const pesos = usePesos(uid);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const propuesta = useMemo(() => {
    if (!dias.data || !pesos.data) return null;
    const g = perfilGasto(perfil, ultimoPeso(pesos.data)?.kg ?? null)!;
    return propuestaCorreccion({
      comidas: dias.data.map((d) => ({ dia: d.day, kcal: Number(d.calories) })),
      pesos: pesos.data.map((p) => ({ dia: p.measured_on, kg: Number(p.weight_kg) })),
      basal: basal({ pesoKg: g.kg, alturaCm: g.alturaCm, edad: g.edad, ecuacion: g.ecuacion }),
      hoy, mantenimiento, revisadaEl,
    });
  }, [dias.data, pesos.data, perfil, hoy, mantenimiento, revisadaEl]);
  if (!propuesta) return null;

  const responder = async (delta: number) => {
    setOcupado(true);
    setError(null);
    try {
      await pedir(nutricion.POST("/onboarding/correction", { body: { effective_from: hoy, delta_kcal: delta } }));
      await clienteConsultas.invalidateQueries({ queryKey: ["nutricion"] });
    } catch (e) {
      setError(e instanceof ErrorNutricion && !e.sinConexion ? e.message : "No se ha podido guardar. Comprueba la conexión.");
      setOcupado(false);
    }
  };
  const kg = propuesta.kgPorSemana;
  const ritmo = Math.abs(kg) < 0.05 ? "Tu peso se mantiene" : `${kg < 0 ? "Bajas" : "Subes"} ${numero(Math.abs(kg), 1)} kg por semana`;
  return (
    <section className="tarjeta revision-plan" aria-labelledby="revision-plan">
      <h2 id="revision-plan" className="revision-titulo">Revisión del plan</h2>
      <p>{ritmo}: tu gasto real es de unas {numero(propuesta.real, 0)} kcal.</p>
      <p className="revision-cambio"><b className="num">{conSigno(propuesta.delta)} kcal</b> al día</p>
      {error && <p className="plan-error" role="alert">{error}</p>}
      <div className="revision-botones">
        <button className="btn btn-sec" disabled={ocupado} onClick={() => void responder(0)}>Ahora no</button>
        <button className="btn btn-primario" disabled={ocupado} onClick={() => void responder(propuesta.delta)}>Ajustar</button>
      </div>
    </section>
  );
}
