import {
  type Barra, estadoDia, fechaLocal, mediasSemanales, numero, PERIODOS, type Periodo, repartoEnergia, serieDiaria, sumarDias,
} from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useSearchParams } from "react-router";
import { consultaNutricion } from "../servicios/consultas";
import { ErrorNutricion } from "../servicios/nutricion";
import { GraficaBarras } from "../ui/GraficaBarras";
import { GraficaLinea } from "../ui/GraficaLinea";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";
import { useDiasProgreso, useResumenProgreso, useYo } from "./datos";

const corto = (dia: string, o: Intl.DateTimeFormatOptions) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-ES", o).replace(".", "");
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Progreso de la comida: medias, días dentro del objetivo, calorías por día (o media por
 * semana en periodos largos) frente al objetivo, reparto de la energía y peso. Los días sin registro no cuentan.
 */
export function ProgresoComida() {
  const [q, setQ] = useSearchParams();
  const periodo: Periodo = PERIODOS.some(([p]) => p === q.get("p")) ? (q.get("p") as Periodo) : "30";
  const dias = Number(periodo);
  const fin = fechaLocal();
  const yo = useYo();
  const uid = yo.data?.id;
  const datos = useDiasProgreso(uid, dias, fin);
  const resumen = useResumenProgreso(uid, dias, fin);
  const fallo = yo.error ?? datos.error ?? resumen.error;

  return (
    <div className="progreso">
      <Segmentado etiqueta="Periodo" valor={periodo} opciones={PERIODOS} onElegir={(p) => setQ(p === "30" ? { ver: "progreso" } : { ver: "progreso", p }, { replace: true })} />
      {fallo ? (
        <p className="vacio-linea vacio-error" role="alert">
          <Icono n="aviso" /><span>{fallo instanceof ErrorNutricion ? fallo.message : "No se ha podido cargar el progreso."}</span>
          <button className="btn-texto" onClick={() => { void datos.refetch(); void resumen.refetch(); }}>Reintentar</button>
        </p>
      ) : !uid || !datos.data || !resumen.data ? <div aria-busy="true"><span className="solo-lector">Cargando…</span></div>
        : <Contenido uid={uid} dias={dias} fin={fin} datos={datos.data} resumen={resumen.data} />}
    </div>
  );
}

/** La dirección antigua de Progreso lleva a la subpestaña de Comida, con su periodo. */
export function RedirigirProgreso() {
  const [q] = useSearchParams();
  const p = q.get("p");
  return <Navigate to={`/comida?ver=progreso${p ? `&p=${encodeURIComponent(p)}` : ""}`} replace />;
}

type Dias = NonNullable<ReturnType<typeof useDiasProgreso>["data"]>;
type Resumen = NonNullable<ReturnType<typeof useResumenProgreso>["data"]>;

function Contenido({ uid, dias, fin, datos, resumen }: { uid: string; dias: number; fin: string; datos: Dias; resumen: Resumen }) {
  const tolerancia = Number(resumen.calorie_goal_tolerance);
  const diarias: Barra[] = serieDiaria(fin, dias, datos).map(({ dia, dato }) => ({
    dia, valor: dato ? Number(dato.calories) : null, objetivo: dato?.calorie_goal ? Number(dato.calorie_goal) : null,
  }));
  const semanal = dias > 31;
  const barras = (semanal ? mediasSemanales(diarias) : diarias).map((b) => ({
    x: b.dia, y: b.valor, ref: b.objetivo, clase: estadoDia(b.valor, b.objetivo, tolerancia),
  }));
  const suma = (k: "protein" | "carbohydrates" | "fat") => datos.reduce((a, d) => a + Number(d[k]), 0);
  const reparto = repartoEnergia(suma("protein"), suma("carbohydrates"), suma("fat"));
  const conObjetivo = datos.filter((d) => d.calorie_goal && Number(d.calorie_goal) > 0).length;
  const dentro = datos.filter((d) => estadoDia(Number(d.calories), d.calorie_goal ? Number(d.calorie_goal) : null, tolerancia) === "dentro").length;
  const etiquetaX = (x: string, i: number, n: number) => {
    if (n <= 7) return capital(corto(x, { weekday: "narrow" }));
    const paso = Math.ceil(n / 5);
    if ((n - 1 - i) % paso !== 0) return null;
    return semanal ? corto(x, { day: "numeric", month: "short" }) : String(Number(x.slice(8)));
  };
  const detalle = (b: { x: string; y: number | null; ref: number | null }) => {
    const cuando = semanal ? `Media de la semana del ${corto(b.x, { day: "numeric", month: "short" })}` : capital(corto(b.x, { weekday: "long", day: "numeric", month: "short" }));
    if (b.y == null || b.ref == null) return cuando;
    const d = Math.round(b.y - b.ref);
    return `${cuando} · ${d === 0 ? "en el objetivo" : `${numero(Math.abs(d), 0)} ${d > 0 ? "por encima" : "por debajo"}`}`;
  };

  return (
    <>
      <div className="cifras">
        <Cifra titulo="Calorías de media" valor={resumen.average_calories != null ? `${numero(Number(resumen.average_calories), 0)} kcal` : "–"} />
        <Cifra titulo="Proteína de media" valor={resumen.average_protein != null ? `${numero(Number(resumen.average_protein), 0)} g` : "–"} />
        <Cifra titulo="Dentro del objetivo" valor={resumen.adherence_percent != null ? `${numero(Number(resumen.adherence_percent), 0)} %` : "–"}
          nota={conObjetivo ? `${dentro} de ${conObjetivo} días (±${numero(tolerancia * 100, 0)} %)` : undefined} />
        <Cifra titulo="Días registrados" valor={`${resumen.logged_days} de ${dias}`} />
      </div>

      <section className="modulo-progreso" aria-labelledby="calorias">
        <h2 id="calorias" className="h2">Calorías</h2>
        <p className="sec">{semanal ? "Media por semana de los días registrados" : "Por día"}</p>
        {datos.length === 0 ? <p className="vacio-texto">Todavía no hay suficientes datos para mostrar esta tendencia.</p> : (
          <>
            <GraficaBarras barras={barras} etiqueta="Calorías frente al objetivo" fmtY={(n) => numero(n, 0)} fmtX={etiquetaX} detalle={detalle} />
            <div className="leyenda">
              <span className="ley-item"><i className="cal-muestra cal-dentro" />Dentro</span>
              <span className="ley-item"><i className="cal-muestra cal-fuera" />Fuera</span>
              <span className="ley-item"><i className="ley-ref" />Objetivo</span>
            </div>
          </>
        )}
      </section>

      {reparto && (
        <section className="modulo-progreso" aria-labelledby="reparto">
          <h2 id="reparto" className="h2">Reparto de la energía</h2>
          <p className="sec">Porcentaje de las calorías del periodo</p>
          <div className="reparto-barra" aria-hidden="true">
            <i className="macro-fondo-proteina" style={{ flexGrow: reparto.proteina }} />
            <i className="macro-fondo-carbos" style={{ flexGrow: reparto.hidratos }} />
            <i className="macro-fondo-grasa" style={{ flexGrow: reparto.grasa }} />
          </div>
          <dl className="ajustar-macros">
            <div className="macro-proteina"><dt>Proteína</dt><dd className="num">{reparto.proteina} %</dd></div>
            <div className="macro-carbos"><dt>Carbohidratos</dt><dd className="num">{reparto.hidratos} %</dd></div>
            <div className="macro-grasa"><dt>Grasa</dt><dd className="num">{reparto.grasa} %</dd></div>
          </dl>
        </section>
      )}

      <Peso uid={uid} desde={sumarDias(fin, 1 - dias)} />
    </>
  );
}

function Cifra({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div className="cifra">
      <span className="cifra-titulo">{titulo}</span>
      <b className="cifra-valor">{valor}</b>
      {nota && <span className="cifra-nota sec">{nota}</span>}
    </div>
  );
}

const ms = (dia: string) => new Date(`${dia}T12:00:00`).getTime();

/** Peso del periodo (PROGRESS.md §7): medidas tal cual y el objetivo, si lo hay. Se añade en «Cuerpo y progreso». */
function Peso({ uid, desde }: { uid: string; desde: string }) {
  const medidas = useQuery(consultaNutricion("/weight", { params: { query: { user_id: uid } } }));
  const objetivo = useQuery(consultaNutricion("/weight/goal", { params: { query: { user_id: uid, day: fechaLocal() } } }));
  const todas = [...(medidas.data ?? [])].sort((a, b) => a.measured_on.localeCompare(b.measured_on));
  const enPeriodo = todas.filter((m) => m.measured_on >= desde);
  const ultima = todas.at(-1);
  const meta = objetivo.data ? Number(objetivo.data.target_weight_kg) : null;

  return (
    <section className="modulo-progreso" aria-labelledby="peso">
      <h2 id="peso" className="h2">Peso</h2>
      {ultima && (
        <p className="sec">
          {`Último: ${numero(Number(ultima.weight_kg), 1)} kg el ${corto(ultima.measured_on, { day: "numeric", month: "long" })}`}
          {meta != null && ` · objetivo ${numero(meta, 1)} kg`}
        </p>
      )}
      {medidas.isPending ? null : enPeriodo.length >= 2 ? (
        <GraficaLinea puntos={enPeriodo.map((m) => ({ x: ms(m.measured_on), y: Number(m.weight_kg) }))} etiqueta="Peso"
          fmtY={(n) => `${numero(n, 1)}`} fmtX={(t) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "")}
          fmtXLargo={(t) => new Date(t).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })} />
      ) : (
        <p className="vacio-texto">{todas.length === 0 ? "Pésate para empezar a ver la evolución." : "Hace falta más de una medida en este periodo para ver la evolución."}</p>
      )}
    </section>
  );
}

const conSigno = (d: number, dec: number) => (Math.abs(d) < 0.5 * 10 ** -dec ? "igual" : `${d > 0 ? "+" : "−"}${numero(Math.abs(d), dec)}`);

