import { errorMedida, fechaLocal, INTENSIDAD_INICIAL, INTENSIDADES, type MedidaPlan, type ModoPlan, numero, type ObjetivoPlan, type PasoPlan, pasosPlan, validarReparto } from "@opengains/core";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { refrescarNutricion } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import { Cambio } from "../ui/Cambio";
import { Icono } from "../ui/Icono";
import { useVolver } from "../ui/volver";
import { EditorReparto } from "./EditorReparto";
import { useMantenimiento } from "./gasto";
import { type Actividad, borradorDe, type Borrador, type Cuestionario, cuestionarioDe, type Ecuacion, type Perfil, perfilDe, repartoDe, useEstadoPlan, useYo } from "./datos";

const OBJETIVOS: [ObjetivoPlan, string][] = [["lose", "Perder grasa"], ["maintain", "Mantener"], ["gain", "Ganar músculo"]];
const NOMBRE_INTENSIDAD: Record<string, string> = { "-0.1": "Suave", "-0.15": "Moderado", "-0.2": "Mayor déficit", "0.05": "Controlado", "0.1": "Mayor aporte" };
const ECUACIONES: [Ecuacion, string][] = [["male", "Hombre"], ["female", "Mujer"]];
// Solo el día a día: los entrenos y las actividades se cuentan con lo que se registra.
const ACTIVIDADES: [Actividad, string, string][] = [
  ["sitting", "Sentado", "Oficina, estudio o casa."],
  ["standing", "De pie", "Comercio, hostelería o docencia."],
  ["physical", "Trabajo físico", "Obra, almacén o campo."],
];
// Solo sirven hasta que la app tenga dos semanas de registros; después manda el gasto medido.
const ENTRENOS: [number, string][] = [[0, "No entreno"], [2, "1 o 2 días"], [4, "3 o 4 días"], [6, "5 o más"]];
const TITULOS: Record<PasoPlan, string> = {
  mode: "", objective: "¿Qué quieres conseguir?", adjustment: "¿A qué ritmo?", age: "¿Cuántos años tienes?",
  equation: "¿Qué variante de la fórmula usamos?", height: "¿Cuánto mides?", weight: "¿Cuánto pesas?",
  activity: "¿Cómo es tu día a día?", training: "¿Cuántos días entrenas?", summary: "Tu plan",
};
const pct = (a: number) => `${a > 0 ? "+" : "−"}${numero(Math.abs(a) * 100, 0)} %`;

/**
 * Configuración del plan de comida: la vía calculada pregunta paso a paso y termina
 * en un reparto editable; la manual va directa al reparto. El borrador se guarda en el servidor al avanzar y tras
 * una pausa al escribir, así que se puede salir y retomar en el mismo paso. `?modo=calculate|manual|revisar`.
 */
export function Plan() {
  const yo = useYo();
  const estado = useEstadoPlan();
  const volver = useVolver("/comida");
  if (yo.isPending || estado.isPending) return <div className="cargando" aria-busy="true"><span className="solo-lector">Cargando…</span></div>;
  if (!yo.data || !estado.data) {
    const e = yo.error ?? estado.error;
    return (
      <main className="pagina plan">
        <header className="cab-barra"><button className="icono-btn" onClick={volver} aria-label="Volver"><Icono n="izq" /></button></header>
        <p className="vacio-linea" role="alert"><Icono n="aviso" />{e instanceof ErrorNutricion ? e.message : "No se ha podido cargar tu plan."}</p>
        <button className="btn btn-sec btn-ancho" onClick={() => { void yo.refetch(); void estado.refetch(); }}>Reintentar</button>
      </main>
    );
  }
  return <Formulario revisar={yo.data.onboarding_complete} borrador={estado.data.draft} perfil={estado.data.profile} />;
}

function Formulario({ revisar, borrador, perfil }: { revisar: boolean; borrador: Borrador | null | undefined; perfil: Perfil | null | undefined }) {
  const [q] = useSearchParams();
  const volver = useVolver("/comida");
  const [c, setC] = useState<Cuestionario>(() => {
    const pedido: ModoPlan | null = q.get("modo") === "manual" ? "manual" : q.get("modo") ? "calculate" : null;
    // Un cuestionario a medias se retoma en su paso, salvo que se pida empezar por la otra vía.
    if (borrador?.mode && borrador.step !== "mode" && (!pedido || pedido === borrador.mode)) return cuestionarioDe(borrador, borrador.mode, borrador.step);
    return cuestionarioDe(perfil, pedido ?? "calculate");
  });
  const [sentido, setSentido] = useState(1);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCampo, setErrorCampo] = useState<Partial<Record<MedidaPlan, string>>>({});
  const [mantenimiento, setMantenimiento] = useState<number | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  // Gasto medido con lo registrado, con las medidas del cuestionario; si aún no se puede medir, calcula el servicio.
  const p = perfilDe(c);
  const gastoRegistrado = useMantenimiento(p && { edad: p.age, alturaCm: p.height_cm, ecuacion: p.equation, vida: p.activity, entrenosSemana: p.trainings_per_week, kg: p.weight_kg });
  const medido = gastoRegistrado?.medido ?? null;

  // Guardado del borrador: en serie, y solo si cambió desde lo último guardado.
  const cola = useRef<Promise<void>>(Promise.resolve());
  const guardado = useRef(JSON.stringify(borradorDe(c)));
  const control = useRef<AbortController | null>(null);
  useEffect(() => { control.current = new AbortController(); return () => control.current?.abort(); }, []);
  const fallo = (e: unknown, texto = "No se han guardado los últimos cambios. Comprueba la conexión.") => {
    if (!control.current?.signal.aborted && !(e instanceof DOMException && e.name === "AbortError")) setError(e instanceof ErrorNutricion && !e.sinConexion ? e.message : texto);
  };
  const guardar = (x: Cuestionario) => {
    const cuerpo = borradorDe(x), texto = JSON.stringify(cuerpo);
    const p = cola.current.catch(() => undefined).then(async () => {
      if (texto === guardado.current) return;
      await pedir(nutricion.PUT("/onboarding/draft", { body: cuerpo, signal: control.current?.signal }));
      guardado.current = texto;
    });
    cola.current = p;
    return p;
  };
  useEffect(() => {
    if (ocupado || JSON.stringify(borradorDe(c)) === guardado.current) return;
    const t = setTimeout(() => { guardar(c).catch((e) => fallo(e)); }, 500);
    return () => clearTimeout(t);
  }, [c, ocupado]); // eslint-disable-line react-hooks/exhaustive-deps

  const pasos = pasosPlan(c.modo, c.objective);
  const i = Math.max(0, pasos.indexOf(c.paso));
  const numerico = c.paso === "age" || c.paso === "height" || c.paso === "weight";
  useEffect(() => { if (!numerico) titulo.current?.focus({ preventScroll: true }); }, [c.paso]); // eslint-disable-line react-hooks/exhaustive-deps

  const ir = (siguiente: Cuestionario, s: number) => {
    setSentido(s);
    setError(null);
    setErrorCampo({});
    setC(siguiente);
    window.scrollTo(0, 0);
    guardar(siguiente).catch((e) => fallo(e));
  };
  const siguientePaso = (x: Cuestionario) => pasosPlan(x.modo, x.objective)[pasosPlan(x.modo, x.objective).indexOf(x.paso) + 1] ?? "summary";

  const calcular = async (x: Cuestionario) => {
    const p = perfilDe(x);
    if (!p) { setError("Faltan datos del cuestionario. Vuelve atrás y revísalos."); return; }
    setOcupado(true);
    setError(null);
    try {
      const plan = await pedir(nutricion.POST("/onboarding/calculate", { body: { ...p, measured_maintenance: medido }, signal: control.current?.signal }));
      setMantenimiento(Number(plan.maintenance_calories));
      ir({ ...x, paso: "summary", reparto: repartoDe(plan.goals) }, 1);
    } catch (e) {
      fallo(e, "No se ha podido calcular. Comprueba la conexión e inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  };

  const confirmar = async () => {
    if (!c.reparto) return;
    const v = validarReparto(c.reparto, c.modo === "calculate");
    if (!v.ok) { setError(v.error); return; }
    const p = c.modo === "calculate" ? perfilDe(c) : null;
    if (c.modo === "calculate" && !p) { setError("Faltan datos del cuestionario. Vuelve atrás y revísalos."); return; }
    setOcupado(true);
    setError(null);
    try {
      await cola.current.catch(() => undefined);
      await pedir(nutricion.POST("/onboarding/complete", { body: { mode: c.modo, profile: p, goals: v.objetivos, effective_from: fechaLocal(), maintenance_calories: p ? mantenimiento : null }, signal: control.current?.signal }));
      await refrescarNutricion();
      volver();
    } catch (e) {
      fallo(e, "No se ha podido guardar tu plan. Comprueba la conexión e inténtalo de nuevo.");
      setOcupado(false);
    }
  };

  /** Elegir en un paso de opciones avanza solo. */
  const elegir = (cambio: Partial<Cuestionario>) => {
    const x = { ...c, ...cambio };
    if (x.paso === "training") { setC(x); void calcular(x); return; }
    ir({ ...x, paso: siguientePaso(x) }, 1);
  };

  const continuar = () => {
    if (c.paso === "summary") { void confirmar(); return; }
    const medidas: MedidaPlan[] = c.paso === "age" ? ["age"] : c.paso === "height" ? ["height_cm"] : c.paso === "weight" ? ["weight_kg", "target_weight_kg"] : [];
    const errores = Object.fromEntries(medidas.map((m) => [m, errorMedida(m, c[m])]).filter(([, e]) => e)) as Partial<Record<MedidaPlan, string>>;
    if (Object.keys(errores).length) { setErrorCampo(errores); return; }
    ir({ ...c, paso: siguientePaso(c) }, 1);
  };

  const atras = () => {
    if (i === 0) { volver(); return; }
    ir({ ...c, paso: pasos[i - 1]! }, -1);
  };

  const opcion = (clave: string, texto: string, elegida: boolean, cambio: Partial<Cuestionario>, detalle?: string) => (
    <button key={clave} type="button" className="opcion" aria-pressed={elegida} disabled={ocupado} onClick={() => elegir(cambio)}>
      <span className="opcion-texto"><b>{texto}</b>{detalle && <span className="sec">{detalle}</span>}</span>
      <Icono n={elegida ? "check" : "der"} />
    </button>
  );
  const medida = (m: MedidaPlan, etiqueta: string, unidad: string, opcional = false) => (
    <label className={`medida${opcional ? " medida-opcional" : ""}`}>
      <span className="medida-etiqueta">{etiqueta}</span>
      <span className="medida-valor">
        <input className="medida-entrada num" name={m} inputMode={m === "age" ? "numeric" : "decimal"} autoComplete="off" enterKeyHint="next"
          autoFocus={!opcional} value={c[m]} placeholder="–" aria-invalid={errorCampo[m] ? true : undefined}
          onChange={(e) => { setC({ ...c, [m]: e.target.value }); setErrorCampo({ ...errorCampo, [m]: undefined }); }} />
        <span className="unidad">{unidad}</span>
      </span>
      {errorCampo[m] && <span className="medida-error" role="alert">{errorCampo[m]}</span>}
    </label>
  );

  const contenido = () => {
    switch (c.paso) {
      case "objective":
        return <div className="opciones">{OBJETIVOS.map(([o, t]) => opcion(o, t, c.objective === o, { objective: o, adjustment: c.objective === o && c.adjustment !== null ? c.adjustment : INTENSIDAD_INICIAL[o] }))}</div>;
      case "adjustment":
        return <div className="opciones">{INTENSIDADES[c.objective ?? "lose"].map((a) => opcion(String(a), NOMBRE_INTENSIDAD[String(a)] ?? pct(a), c.adjustment === a, { adjustment: a }, `${pct(a)} sobre tu mantenimiento`))}</div>;
      case "equation":
        return <div className="opciones">{ECUACIONES.map(([e, t]) => opcion(e, t, c.equation === e, { equation: e }))}</div>;
      case "activity":
        return <div className="opciones">{ACTIVIDADES.map(([a, t, d]) => opcion(a, t, c.activity === a, { activity: a }, d))}</div>;
      case "training":
        return <div className="opciones">{ENTRENOS.map(([n, t]) => opcion(String(n), t, c.trainings_per_week === n, { trainings_per_week: n }))}</div>;
      case "age": return medida("age", "Edad", "años");
      case "height": return medida("height_cm", "Altura", "cm");
      case "weight": return <>{medida("weight_kg", "Peso actual", "kg")}{medida("target_weight_kg", "Peso objetivo (opcional)", "kg", true)}</>;
      case "summary":
        return c.reparto && <>
          <EditorReparto reparto={c.reparto} calculado={c.modo === "calculate"} onCambiar={(reparto) => setC({ ...c, reparto })} />
          {c.modo === "calculate" && <p className="sec plan-nota">Se recalcula cada lunes con lo que registras.</p>}
        </>;
      default: return null;
    }
  };
  const subtitulo =
    c.paso === "equation" ? "La fórmula de Mifflin–St Jeor tiene una variante para hombres y otra para mujeres."
    : c.paso === "weight" && !revisar ? "Será tu primera medida de peso."
    : c.paso === "activity" ? "Sin contar los entrenos."
    : c.paso === "summary" && mantenimiento !== null ? `Tu mantenimiento ${medido !== null ? "medido" : "estimado"} es de ${numero(mantenimiento, 0)} kcal.`
    : null;
  const conBoton = numerico || c.paso === "summary";

  return (
    <main className={`pagina plan${conBoton ? " con-barra" : ""}`}>
      <header className="cab-barra plan-cab">
        <button className="icono-btn" onClick={atras} disabled={ocupado} aria-label={i === 0 ? "Salir" : "Paso anterior"}><Icono n="izq" /></button>
        <span className="plan-contexto">{revisar ? "Revisar mi plan" : ""}</span>
        <span className="plan-cuenta num" aria-hidden="true">{pasos.length > 1 ? `${i + 1}/${pasos.length}` : ""}</span>
      </header>
      {pasos.length > 1 && (
        <div className="plan-progreso" role="progressbar" aria-label="Progreso del cuestionario" aria-valuemin={1} aria-valuemax={pasos.length} aria-valuenow={i + 1}>
          <span style={{ transform: `scaleX(${(i + 1) / pasos.length})` }} />
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); continuar(); }} noValidate>
        <Cambio clave={c.paso} sentido={sentido}>
          <h1 ref={titulo} tabIndex={-1} className="plan-pregunta">{c.paso === "summary" && c.modo === "manual" ? "Tus objetivos" : TITULOS[c.paso]}</h1>
          {subtitulo && <p className="sec plan-sub">{subtitulo}</p>}
          <div className="plan-cuerpo">{contenido()}</div>
        </Cambio>
        {error && !conBoton && <p className="plan-error" role="alert">{error}</p>}
        {conBoton && (
          <div className="barra-fija plan-barra">
            {error && <p className="plan-error" role="alert">{error}</p>}
            <button className="btn btn-primario btn-ancho" type="submit" disabled={ocupado}>
              {ocupado ? "Guardando…" : c.paso === "summary" ? (revisar ? "Aplicar desde hoy" : "Empezar") : "Continuar"}
            </button>
          </div>
        )}
      </form>
    </main>
  );
}
