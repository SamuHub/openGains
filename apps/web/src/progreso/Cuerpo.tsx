import {
  cambioSemanal, type Composicion, composicion, estaCompletada, fechaLocal, numero, type Variacion,
} from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useEstadoPlan } from "../comida/datos";
import { useDuenoDelMovil } from "../lib/peso";
import { consultaNutricion } from "../servicios/consultas";
import { useEstado } from "../estado";
import { GraficaLinea } from "../ui/GraficaLinea";
import { Icono } from "../ui/Icono";
import { Segmentado } from "../ui/Segmentado";
import { Recomposicion } from "./Recomposicion";

type Serie = "kg" | "grasaKg" | "magraKg";
const SERIES: [Serie, string][] = [["kg", "Peso"], ["grasaKg", "Grasa"], ["magraKg", "Masa magra"]];

const ms = (dia: string) => new Date(`${dia}T12:00:00`).getTime();
export const fecha = (dia: string, op: Intl.DateTimeFormatOptions) => new Date(ms(dia)).toLocaleDateString("es-ES", op).replace(".", "");
const kg = (n: number) => numero(n, 1);

/**
 * Cuerpo, arriba de «Cuerpo y progreso»: la última medida de la báscula (peso, grasa y masa magra, con el
 * cambio de la media de su semana), la evolución con todas las medidas y el detalle de la última medida completada a mano.
 * Las medidas son las de la cuenta del móvil.
 */
export function Cuerpo({ uid }: { uid: string }) {
  const todas = useComposiciones(uid);
  const { perfilId } = useEstado();
  const esDueno = useDuenoDelMovil() === perfilId;
  if (!todas) return null;
  const ultima = todas.at(-1);
  if (!ultima) return <SinMedidas />;
  const semanal = cambioSemanal(todas);
  const cambio = semanal?.cambio;
  const deHoy = ultima.dia === fechaLocal();

  return (
    <>
      <section className="tarjeta cuerpo-ultima" aria-labelledby="cuerpo-ultima">
        <h2 id="cuerpo-ultima" className="sec cuerpo-fecha">{fecha(ultima.dia, { weekday: "long", day: "numeric", month: "long" })}</h2>
        <dl className="cuerpo-cifras">
          <Cifra nombre="Peso" valor={kg(ultima.kg)} variacion={cambio?.kg} />
          {/* Sin grasa en la última medida, solo el peso: dos guiones no dicen nada. */}
          {ultima.grasaKg !== null && <>
            <Cifra nombre="Grasa" valor={kg(ultima.grasaKg)} nota={ultima.grasaPct === null ? undefined : `${numero(ultima.grasaPct, 1)} %`} variacion={cambio?.grasaKg} />
            <Cifra nombre="Masa magra" valor={ultima.magraKg === null ? null : kg(ultima.magraKg)} variacion={cambio?.magraKg} />
          </>}
        </dl>
        {semanal && <p className="sec cuerpo-frente">Media semanal, frente a la del {fecha(semanal.lunesAnterior, { day: "numeric", month: "long" })}</p>}
        {esDueno && !(deHoy && estaCompletada(ultima)) && (
          <Link to="/progreso/completar" className="btn btn-sec btn-ancho cuerpo-completar"><Icono n="mas" />{deHoy ? "Completar" : "Añadir medida"}</Link>
        )}
      </section>
      <Recomposicion medidas={todas} />
      <Evolucion medidas={todas} />
      <Detalle c={todas.findLast(estaCompletada) ?? ultima} ultima={ultima.dia} editable={esDueno} />
    </>
  );
}

/** Medidas de la cuenta con la composición en números, de la más antigua a la última; undefined mientras cargan. */
export function useComposiciones(uid: string | undefined): Composicion[] | undefined {
  const medidas = useQuery({ ...consultaNutricion("/weight", { params: { query: { user_id: uid ?? "" } } }), enabled: !!uid });
  const plan = useEstadoPlan();
  const altura = plan.data?.profile ? Number(plan.data.profile.height_cm) : null;
  return useMemo(() => medidas.data && medidas.data.map((m) => composicion(m, altura)).filter((c): c is Composicion => c !== null)
    .sort((a, b) => a.dia.localeCompare(b.dia)), [medidas.data, altura]);
}

/** Una cifra de la última medida (kg) con el cambio de su media semanal. */
export function Cifra({ nombre, valor, nota, variacion }: { nombre: string; valor: string | null; nota?: string; variacion?: Variacion | null }) {
  return (
    <div className="cuerpo-cifra">
      <dt className="sec">{nombre}</dt>
      <dd>
        <b className="num">{valor ?? "–"}{valor && <small> kg</small>}</b>
        {nota && <span className="sec num"> {nota}</span>}
        {variacion && (
          <span className={`cuerpo-cambio cuerpo-${variacion.sentido} num`}>
            {variacion.sentido === "estable" ? "Estable" : `${variacion.diferencia > 0 ? "+" : "−"}${kg(Math.abs(variacion.diferencia))} kg`}
          </span>
        )}
      </dd>
    </div>
  );
}

/** Todas las medidas de la cifra elegida, cada una con su punto. */
function Evolucion({ medidas }: { medidas: Composicion[] }) {
  const conGrasa = medidas.some((m) => m.grasaKg !== null);
  const [serie, setSerie] = useState<Serie>("kg");
  const elegida = conGrasa ? serie : "kg";
  const puntos = useMemo(() => medidas.flatMap((m) => (m[elegida] !== null ? [{ x: ms(m.dia), y: m[elegida]! }] : [])), [medidas, elegida]);
  const nombre = SERIES.find(([s]) => s === elegida)![1];
  return (
    <section className="modulo-progreso" aria-labelledby="cuerpo-evolucion">
      <h2 id="cuerpo-evolucion" className="h2">Evolución</h2>
      {conGrasa && <Segmentado etiqueta="Cifra" valor={elegida} opciones={SERIES} onElegir={setSerie} className="cuerpo-series" />}
      {puntos.length >= 2 ? (
        <GraficaLinea conPuntos puntos={puntos} etiqueta={nombre} fmtY={kg}
          fmtX={(t) => new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "")}
          fmtXLargo={(t) => new Date(t).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })} />
      ) : (
        <p className="vacio-texto">Con dos medidas verás aquí la evolución.</p>
      )}
    </section>
  );
}

/**
 * El resto de lo que mide la báscula, de la última medida completada a mano, con su fecha si no es la última. BMR
 * y AMR son fórmulas de la báscula: solo se enseñan.
 */
function Detalle({ c, ultima, editable }: { c: Composicion; ultima: string; editable: boolean }) {
  const filas = ([
    ["Agua", c.aguaPct, "%", 1], ["Músculo", c.musculoPct, "%", 1], ["Hueso", c.huesoKg, "kg", 1],
    ["IMC", c.imc, "", 1], ["BMR", c.bmr, "kcal", 0], ["AMR", c.amr, "kcal", 0],
  ] as [string, number | null, string, number][]).filter(([, v]) => v !== null) as [string, number, string, number][];
  if (!filas.length) return null;
  return (
    <section className="modulo-progreso" aria-labelledby="cuerpo-detalle">
      <div className="fila-titulo">
        <h2 id="cuerpo-detalle" className="h2">Detalle</h2>
        {editable && estaCompletada(c) && (
          <Link to={`/progreso/completar?dia=${c.dia}`} className="icono-btn" aria-label="Editar detalle"><Icono n="editar" /></Link>
        )}
      </div>
      {c.dia !== ultima && <p className="sec">{fecha(c.dia, { day: "numeric", month: "long" })}</p>}
      <dl className="cuerpo-detalle">
        {filas.map(([nombre, v, unidad, dec]) => (
          <div key={nombre}>
            <dt className="sec">{nombre}</dt>
            <dd className="num">{numero(v, dec)}{unidad && <small> {unidad}</small>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Sin medidas: a la dueña del móvil, el paso para añadir la primera; a las demás personas, nada. */
export function SinMedidas() {
  const dueno = useDuenoDelMovil();
  const { perfilId } = useEstado();
  if (!dueno || dueno !== perfilId) return null;
  return (
    <Link to="/progreso/completar" className="tarjeta cuerpo-vacio">
      <span className="cuadro-icono"><Icono n="bascula" /></span>
      <b>Pésate para empezar</b>
      <Icono n="der" />
    </Link>
  );
}
