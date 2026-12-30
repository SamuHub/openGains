import {
  type Actividad, aplicarPendientes, balanceSemana, basal, cambioSemanal, fechaLocal, gastoActividad, gastoAndar, gastoDia, gastoEntrenos, nombreDeporte,
  numero, VIDA_DIARIA, objetivoPasos, rutaMiniLinea, semanaDe, semanasCuerpo, sumarDias, tocaPesarse,
} from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { Link } from "react-router";
import { actividadesEntre } from "../cardio/datos";
import { MiniaturaActividad } from "../cardio/Fila";
import { duracionCorta, lineaDetalle } from "../cardio/formato";
import { useCola } from "../comida/cola";
import { useComidasDia, useDiasProgreso, useEstadoPlan, useObjetivosDia, useYo } from "../comida/datos";
import { diasGasto, useRegistros } from "../comida/gasto";
import { BarrasMacros, Quedan } from "../comida/Resumen";
import { BalanceDia } from "./BalanceDia";
import { Cifra, fecha, SinMedidas, useComposiciones } from "../progreso/Cuerpo";
import { AnilloPasos } from "../ui/AnilloPasos";
import { AvisoResumen, Wrappeds } from "../repaso/Entradas";
import { sesionActiva } from "../db/acciones";
import { historial } from "../db/consultas";
import { db } from "../db/db";
import { resumenMuscularSemana, resumenSesiones } from "../db/estadisticas";
import { useEstado } from "../estado";
import { MapaMuscularSemana } from "../gym/MapaMuscularSemana";
import { esInstalada, esIOS } from "../lib/dispositivo";
import { useRecordatorio } from "../lib/avisos";
import { useDuenoDelMovil, usePesoEnCache } from "../lib/peso";
import { Inicial } from "../perfil/Inicial";
import { useDiasPasos, useDiasSalud, usePasosPorHora } from "../servicios/iphone";
import { BarraCompacta, ConPunto, useEnUnaLinea, usePasado } from "../ui/Cabecera";
import { AccesoCuerpo } from "../ui/AccesoCuerpo";
import { CalendarioGeneral } from "../ui/CalendarioGeneral";
import { Escalonado, Paso } from "../ui/Entrada";
import { Marca } from "../ui/Logo";
import { Icono } from "../ui/Icono";

const n = (v: string | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v));
const inicioDeHoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Inicio: saludo, entreno en curso y mapa muscular; debajo, a todo el ancho, comida, actividad y cuerpo. */
export function Hoy() {
  const { perfilId } = useEstado();
  const nombre = useLiveQuery(async () => (await db.perfiles.get(perfilId))?.nombre?.trim() ?? "", [perfilId]);
  const avisoIOS = useLiveQuery(async () => !(await db.meta.get("avisoInstalarVisto")), []);
  const entrenos = useEntrenosDeHoy();
  const [ref, pasado] = usePasado<HTMLHeadingElement>();
  const saludo = nombre ? `Hola, ${nombre}` : "Hola";
  const [refSaludo, ajuste] = useEnUnaLinea<HTMLSpanElement>(saludo, 56, 34);

  return (
    <main className="inicio">
      <header className="portada">
        <div className="portada-sup">
          <Marca />
          <div className="cab-seccion-acciones"><AccesoCuerpo /><CalendarioGeneral /><Inicial /></div>
        </div>
        <h1 ref={ref} className={ajuste.envolver ? undefined : "una-linea"} style={{ fontSize: ajuste.tam }}>
          <span ref={refSaludo}><ConPunto texto={saludo} /></span>
        </h1>
        <ModuloEntreno />
        <BarraCompacta visible={pasado} titulo={saludo} />
      </header>

      <Escalonado className="inicio-cuerpo">
        <AvisoResumen />
        {avisoIOS && esIOS() && !esInstalada() && (
          <aside className="banda-info">
            <Icono n="compartir" />
            <p><b>Instálala en tu iPhone.</b> Toca Compartir y después «Añadir a pantalla de inicio». Así funciona sin conexión, a pantalla completa y con avisos.</p>
            <button className="icono-btn" aria-label="Cerrar aviso" onClick={() => db.meta.put({ clave: "avisoInstalarVisto", valor: true })}><Icono n="x" /></button>
          </aside>
        )}
        <ModuloComida entrenos={entrenos} />
        <ModuloActividad />
        <ModuloCuerpo />
        <Wrappeds />
      </Escalonado>
    </main>
  );
}

const medianoche = (dia: string) => new Date(`${dia}T00:00:00`).getTime();

/** Pasos de Salud de la semana de la dueña del móvil, para lo andado en el gasto. */
function usePasosSemana() {
  const hoy = fechaLocal();
  return { hoy, dias: useDiasPasos(semanaDe(hoy)[0]!, hoy) };
}

/**
 * Actividad del día: con Salud, el anillo de pasos frente al objetivo y, a su lado, las barras por
 * horas; debajo, la última actividad de hoy en una fila. Sin nada de eso, no sale.
 */
function ModuloActividad() {
  const { perfilId } = useEstado();
  const dueno = useDuenoDelMovil();
  const hoy = fechaLocal();
  const deHoy = useLiveQuery(() => actividadesEntre(perfilId, medianoche(hoy), medianoche(sumarDias(hoy, 1))), [perfilId, hoy]);
  const dias = useDiasSalud(sumarDias(hoy, -30), hoy);
  const horas = usePasosPorHora(hoy);
  const objetivo = useMemo(() => (dias ? objetivoPasos(dias, hoy) : null), [dias, hoy]);
  const pasos = dueno === perfilId && dias?.length ? dias.find((d) => d.dia === hoy)?.pasos ?? 0 : null;
  const ultima = deHoy?.reduce<Actividad | null>((u, a) => (!u || a.inicio > u.inicio ? a : u), null);
  if (!ultima && pasos === null) return null;

  const ahora = new Date().getHours();
  const max = Math.max(1, ...(horas ?? []));
  const conPasos = (horas ?? []).flatMap((v, h) => (v ? [`${h} h ${numero(v, 0)}`] : []));
  return (
    <Paso as="section" className="tarjeta inicio-actividad" aria-labelledby="inicio-cardio">
      <h2 id="inicio-cardio" className="inicio-titulo"><ConPunto texto="Actividad" /></h2>
      {pasos !== null && (
        <Link to="/cardio?ver=movimiento" className="inicio-anillo-fila">
          <AnilloPasos pasos={pasos} objetivo={objetivo} />
          <span className="inicio-anillo-lado">
            <span className="sec num">{!objetivo ? "Pasos hoy" : pasos >= objetivo ? "Objetivo cumplido" : `Objetivo ${numero(objetivo, 0)}`}</span>
            {horas && (
              <span className="inicio-horas" role="img" aria-label={conPasos.length ? `Pasos por horas: ${conPasos.join(", ")}` : "Aún sin pasos por horas"}>
                <span className="inicio-horas-barras" aria-hidden="true">
                  {horas.map((v, h) => <i key={h} className={h > ahora ? "futura" : undefined} style={{ ["--altura" as string]: `${(v / max) * 100}%` }} />)}
                </span>
                <span className="inicio-horas-eje" aria-hidden="true"><span>0 h</span><span>12 h</span><span>24 h</span></span>
              </span>
            )}
          </span>
        </Link>
      )}
      {ultima && <FilaUltima a={ultima} />}
    </Paso>
  );
}

/** La última actividad de hoy: su ruta o su ilustración, el nombre y la cifra principal. */
function FilaUltima({ a }: { a: Actividad }) {
  const manual = a.fuente === "manual";
  const linea = manual ? lineaDetalle(a) : duracionCorta(a.enMovimiento);
  return (
    <Link to={`/cardio/${a.id}`} className="inicio-ultima">
      <MiniaturaActividad actividad={a} className="inicio-ultima-mini" />
      <span className="inicio-ultima-texto">
        <b>{a.nota.trim() || nombreDeporte(a.deporte)}</b>
        {linea && <span className="sec">{linea}</span>}
      </span>
      <span className="inicio-ultima-cifra num">
        {manual ? duracionCorta(a.enMovimiento) : <>{numero(a.distancia / 1000)} <small>km</small></>}
      </span>
      <Icono n="der" />
    </Link>
  );
}

type Entrenos = ReturnType<typeof useEntrenosDeHoy>;

/** Sesiones terminadas hoy, con su tipo y duración para estimar el gasto. */
function useEntrenosDeHoy() {
  const { perfilId, catalogo, ajustes } = useEstado();
  return useLiveQuery(async () => {
    const hoy = inicioDeHoy();
    const [ultimas, tipos] = await Promise.all([
      historial(perfilId, catalogo, ajustes, 6), resumenSesiones(perfilId, catalogo, hoy),
    ]);
    const tipo = new Map(tipos.map((t) => [t.id, t.tipo]));
    return ultimas.filter((h) => h.sesion.inicio >= hoy).map((h) => ({ ...h, tipo: tipo.get(h.sesion.id) ?? "fuerza" }));
  }, [perfilId, catalogo, ajustes]);
}

function ModuloEntreno() {
  const { perfilId, catalogo, ajustes } = useEstado();
  const { pesoCorporal, pctPesoCorporal } = ajustes;
  const activa = useLiveQuery(() => sesionActiva(perfilId), [perfilId]);
  const resumen = useLiveQuery(
    () => resumenMuscularSemana(perfilId, catalogo, Date.now(), { pesoCorporal, pctPesoCorporal }),
    [perfilId, catalogo, pesoCorporal, pctPesoCorporal],
  );
  return (
    <section className="portada-entreno" aria-label="Entreno de hoy">
      {activa && (
        <Link to={`/entreno/${activa.id}`} className="entreno-hoy">
          <span className="cuadro-icono"><Icono n="gym" /></span>
          <span className="entreno-hoy-texto">
            <span className="entreno-hoy-etiqueta">En curso</span>
            <b className="entreno-hoy-nombre">{activa.nombre}</b>
          </span>
          <Icono n="flecha" />
        </Link>
      )}
      <Link to="/gym" className="panel-mapa portada-mapa">
        <MapaMuscularSemana semana={resumen} />
      </Link>
    </section>
  );
}

function ModuloComida({ entrenos }: { entrenos: Entrenos }) {
  const yo = useYo();
  const uid = yo.data?.id;
  const hoy = fechaLocal();
  const dueno = useDuenoDelMovil();
  const deHoy = useLiveQuery(() => dueno ? actividadesEntre(dueno, medianoche(hoy), medianoche(sumarDias(hoy, 1))) : [], [dueno, hoy]);
  const comidas = useComidasDia(uid, hoy);
  const objetivos = useObjetivosDia(uid, hoy);
  const plan = useEstadoPlan();
  const cola = useCola(uid);
  const peso = usePesoEnCache();
  const { dias: pasos } = usePasosSemana();
  // Días anteriores de la semana para el balance: lo registrado y lo comido (hoy sale de lo de arriba, con la cola).
  const lunes = semanaDe(hoy)[0]!;
  const registros = useRegistros(lunes, hoy);
  const comidoSemana = useDiasProgreso(uid, 7, hoy);
  if (!yo.data) return null;
  if (!yo.data.onboarding_complete) {
    return (
      <Paso as="section" className="tarjeta inicio-comida" aria-labelledby="inicio-comida">
        <h2 id="inicio-comida" className="inicio-titulo"><ConPunto texto="Comida" /></h2>
        <Link to="/comida" className="inicio-fila"><span className="cuadro-icono"><Icono n="comida" /></span><b>Crea tu plan de comida</b><Icono n="der" /></Link>
      </Paso>
    );
  }
  const { totales: t } = aplicarPendientes(hoy, comidas.data?.meals ?? [], cola);
  const o = objetivos.data;
  const objetivo = o ? n(o.calories) : null;

  // Gasto estimado: hace falta el perfil del plan calculado (edad, altura y ecuación) y un peso.
  const perfil = plan.data?.profile;
  const kg = peso ?? (perfil ? Number(perfil.weight_kg) : null);
  // Con pasos de hoy en Salud, la vida diaria es la digestión más lo andado; sin ellos, la del plan.
  const pasosHoy = pasos?.find((p) => p.dia === hoy);
  const b = perfil && kg ? basal({ pesoKg: kg, alturaCm: Number(perfil.height_cm), edad: perfil.age, ecuacion: perfil.equation }) : 0;
  const vida = perfil ? VIDA_DIARIA[perfil.activity] : undefined;
  const gasto = perfil && kg ? gastoDia({
    basal: b, vida,
    andar: pasosHoy ? gastoAndar(pasosHoy.metrosAndados, kg) : null,
    cardio: (deHoy ?? []).reduce((suma, a) => suma + gastoActividad(a, kg), 0),
    entreno: gastoEntrenos((entrenos ?? []).map((h) => ({ minutos: h.duracion / 60, tipo: h.tipo })), kg),
  }) : null;
  const gastoAntes = registros && kg ? new Map(diasGasto(registros, kg).map((d) => [d.dia, gastoDia({ basal: b, vida, ...d }).total])) : null;
  const semana = gasto && gastoAntes && comidoSemana.data ? balanceSemana([
    ...comidoSemana.data.filter((d) => d.day < hoy).map((d) => ({ dia: d.day, comido: Number(d.calories), gasto: gastoAntes.get(d.day) ?? gastoDia({ basal: b, vida }).total })),
    { dia: hoy, comido: t.calories, gasto: gasto.total },
  ], hoy) : null;

  return (
    <Paso as="section" className="inicio-comida" aria-labelledby="inicio-comida">
      <Link to="/comida" className="tarjeta inicio-comida-enlace">
        <div className="inicio-linea-titulo">
          <h2 id="inicio-comida" className="inicio-titulo"><ConPunto texto="Comida" /></h2>
          <span className="sec num inicio-total">{numero(t.calories, 0)}{objetivo ? ` / ${numero(objetivo, 0)}` : ""} kcal</span>
        </div>
        <Quedan totales={t} objetivo={objetivo} className="inicio-quedan" />
        <BarrasMacros totales={t} objetivos={o ? { calorias: n(o.calories), proteina: n(o.protein), carbos: n(o.carbohydrates), grasa: n(o.fat) } : null} clave="inicio" />
        {gasto && <BalanceDia comido={t.calories} gasto={gasto} semana={semana} />}
      </Link>
    </Paso>
  );
}

/**
 * Cuerpo: la última medida de la báscula (peso, grasa y masa magra) con su cambio frente a la anterior y la
 * curva del peso de las últimas 8 semanas. Lleva a «Cuerpo y progreso».
 */
function ModuloCuerpo() {
  const yo = useYo();
  const medidas = useComposiciones(yo.data?.id);
  if (!medidas) return null;
  const ultima = medidas.at(-1);
  if (!ultima) return <SinMedidas />;
  return <TarjetaCuerpo medidas={medidas} />;
}

/** «Toca pesarte» el día del recordatorio, hasta que haya una pesada de hoy; solo a la dueña del móvil. */
function TocaPesarte({ ultimaPesada }: { ultimaPesada: string }) {
  const dueno = useDuenoDelMovil();
  const { perfilId } = useEstado();
  const { recordatorio } = useRecordatorio();
  if (dueno !== perfilId || !tocaPesarse(recordatorio, fechaLocal(), ultimaPesada)) return null;
  return (
    <Link to="/progreso" className="tarjeta cuerpo-vacio inicio-toca">
      <span className="cuadro-icono"><Icono n="bascula" /></span>
      <b>Toca pesarte</b>
      <Icono n="der" />
    </Link>
  );
}

function TarjetaCuerpo({ medidas }: { medidas: NonNullable<ReturnType<typeof useComposiciones>> }) {
  const ultima = medidas.at(-1)!;
  const cambio = cambioSemanal(medidas)?.cambio;
  const serie = semanasCuerpo(medidas, fechaLocal(), 8).map((s) => s.medida?.kg ?? null);
  const linea = rutaMiniLinea(serie, 320, 48);
  const kg1 = (n: number | null) => (n === null ? null : numero(n, 1));
  return (
    <Paso as="section" className="inicio-modulo-cuerpo" aria-labelledby="inicio-cuerpo">
      <TocaPesarte ultimaPesada={ultima.dia} />
      <Link to="/progreso" className="tarjeta inicio-comida-enlace">
        <div className="inicio-linea-titulo">
          <h2 id="inicio-cuerpo" className="inicio-titulo"><ConPunto texto="Cuerpo" /></h2>
          <span className="sec inicio-total">{fecha(ultima.dia, { day: "numeric", month: "short" })}</span>
        </div>
        <dl className="cuerpo-cifras">
          <Cifra nombre="Peso" valor={kg1(ultima.kg)} variacion={cambio?.kg} />
          {ultima.grasaKg !== null && <>
            <Cifra nombre="Grasa" valor={kg1(ultima.grasaKg)} variacion={cambio?.grasaKg} />
            <Cifra nombre="Masa magra" valor={kg1(ultima.magraKg)} variacion={cambio?.magraKg} />
          </>}
        </dl>
        {linea && (
          <figure className="inicio-linea">
            <svg viewBox="0 0 320 48" role="img" aria-label="Peso de las últimas 8 semanas">
              <path className="guia" d="M0 47h320" />
              <path className="trazo" d={linea.d} />
              <circle cx={linea.fin.x} cy={linea.fin.y} r="3" />
            </svg>
          </figure>
        )}
      </Link>
    </Paso>
  );
}
