import { pasosPlan } from "@opengains/core";
import { Link, useSearchParams } from "react-router";
import { Inicial } from "../perfil/Inicial";
import { ErrorNutricion } from "../servicios/nutricion";
import { volverAEntrar } from "../sync/sync";
import { Cabecera } from "../ui/Cabecera";
import { AccesoCuerpo } from "../ui/AccesoCuerpo";
import { CalendarioGeneral } from "../ui/CalendarioGeneral";
import { Icono } from "../ui/Icono";
import { Subpestanas } from "../ui/Subpestanas";
import { Dia, diaValido } from "./Dia";
import { PlanComida } from "./Objetivos";
import { RevisionPlan } from "./PlanSemanal";
import { ProgresoComida } from "./Progreso";
import { useEstadoPlan, useYo } from "./datos";

/**
 * Comida: sin plan, la configuración inicial; con plan, tres pestañas: el día elegido (`?dia=AAAA-MM-DD`, hoy por
 * defecto), el progreso (`?ver=progreso`) y el plan con objetivos y alimentos propios (`?ver=plan`).
 */
export function Comida() {
  const yo = useYo();
  const [q, setQ] = useSearchParams();
  const dia = diaValido(q.get("dia"));
  const vista = VISTAS.find(([v]) => v === q.get("ver"))?.[0] ?? "dia";
  const conPlan = yo.data?.onboarding_complete;
  const elegir = (d: string) => setQ(d === diaValido(null) ? {} : { dia: d }, { replace: true });
  const cambiarVista = (v: Vista) => setQ(v !== "dia" ? { ver: v } : dia === diaValido(null) ? {} : { dia }, { replace: true });
  return (
    <main className="pagina comida">
      <Cabecera titulo="Comida">
        <AccesoCuerpo />
        <CalendarioGeneral dia={dia} onElegir={elegir} />
        <Inicial />
      </Cabecera>
      {yo.isPending ? <div aria-busy="true"><span className="solo-lector">Cargando…</span></div>
        : yo.error || !yo.data ? <SinServicio error={yo.error} reintentar={() => void yo.refetch()} />
        : !conPlan ? <EmpezarPlan />
        : (
          <>
            <Subpestanas etiqueta="Comida" opciones={VISTAS} valor={vista} onElegir={cambiarVista} />
            {vista === "progreso" ? <ProgresoComida />
              : vista === "plan" ? <PlanComida />
              : <>
                {dia === diaValido(null) && <RevisionPlan uid={yo.data.id} />}
                <Dia uid={yo.data.id} dia={dia} reintentar={() => void yo.refetch()} elegir={elegir} />
              </>}
          </>
        )}
    </main>
  );
}

type Vista = "dia" | "progreso" | "plan";
const VISTAS: [Vista, string][] = [["dia", "Día"], ["progreso", "Progreso"], ["plan", "Plan"]];

function SinServicio({ error, reintentar }: { error: unknown; reintentar: () => void }) {
  return (
    <div className="vacio-linea vacio-error" role="alert">
      <Icono n="aviso" />
      <span>{error instanceof ErrorNutricion ? error.message : "No se ha podido cargar la comida."}</span>
      {error instanceof ErrorNutricion && error.estado === 401
        ? <button className="btn-texto" onClick={volverAEntrar}>Entrar</button>
        : <button className="btn-texto" onClick={reintentar}>Reintentar</button>}
    </div>
  );
}

/** Primera vez: las dos vías para crear el plan, o seguir con el que quedó a medias. */
function EmpezarPlan() {
  const estado = useEstadoPlan();
  const b = estado.data?.draft;
  const aMedias = b?.mode && b.step !== "mode" ? b : null;
  const pasos = aMedias ? pasosPlan(aMedias.mode!, aMedias.objective) : [];
  return (
    <section className="empezar-plan" aria-labelledby="empezar-plan">
      <h2 id="empezar-plan" className="h2">Crea tu plan</h2>
      <ul className="filas-enlace">
        {aMedias && (
          <li>
            <Link to="/comida/plan" className="fila-opcion">
              <span className="opcion-texto"><b>Seguir con tu plan</b><span className="sec">Paso {pasos.indexOf(aMedias.step) + 1} de {pasos.length}</span></span>
              <Icono n="der" />
            </Link>
          </li>
        )}
        <li>
          <Link to="/comida/plan?modo=calculate" className="fila-opcion">
            <span className="opcion-texto"><b>Calcular mi plan</b><span className="sec">Con tu edad, medidas y actividad</span></span>
            <Icono n="der" />
          </Link>
        </li>
        <li>
          <Link to="/comida/plan?modo=manual" className="fila-opcion">
            <span className="opcion-texto"><b>Ya conozco mis objetivos</b><span className="sec">Calorías y macros a mano</span></span>
            <Icono n="der" />
          </Link>
        </li>
      </ul>
      <p className="sec plan-nota">Para mayores de 18 años. El cálculo no contempla embarazo, lactancia ni necesidades clínicas.</p>
    </section>
  );
}
