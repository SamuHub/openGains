import {
  type Composicion, composicion, extremos, fechaLocal, NOMBRE_OBJETIVO, progresoCombinado, sumarDias, tendenciaCuerpo, tendenciaPeso, type Veredicto, veredicto,
} from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router";
import { useEstadoPlan, useYo } from "../comida/datos";
import { ajustesPorDefecto, db } from "../db/db";
import { entradasEntre } from "../db/estadisticas";
import { useEstado } from "../estado";
import { useDuenoDelMovil } from "../lib/peso";
import { consultaNutricion } from "../servicios/consultas";
import { Icono } from "../ui/Icono";

const SEMANAS_FUERZA = 8;

/**
 * Objetivo de la dueña del móvil (el del plan de Comida) y si va bien: tendencia del peso de las últimas 4 semanas
 * (con al menos una semana entre la primera y la última pesada), cambio del 1RM estimado del ejercicio principal en
 * 8 semanas, entrenos por semana en las últimas 4 y, con la báscula, la grasa y la masa magra de las últimas 6. `undefined` mientras carga; `null` si no hay plan calculado.
 */
export function useVeredicto(): { objetivo: string; v: Veredicto } | null | undefined {
  const { catalogo } = useEstado();
  const yo = useYo();
  const plan = useEstadoPlan();
  const dueno = useDuenoDelMovil();
  const medidas = useQuery({ ...consultaNutricion("/weight", { params: { query: { user_id: yo.data?.id ?? "" } } }), enabled: !!yo.data });
  const hoy = fechaLocal();
  const gym = useLiveQuery(async () => {
    if (!dueno) return null;
    const hasta = new Date(`${sumarDias(hoy, 1)}T00:00:00`).getTime();
    const desde = new Date(`${sumarDias(hoy, 1 - SEMANAS_FUERZA * 7)}T00:00:00`).getTime();
    const [entradas, ajustes] = await Promise.all([entradasEntre(dueno, desde, hasta, catalogo), db.ajustes.get(dueno)]);
    return { entradas, desde, hasta, ajustes: { ...ajustesPorDefecto(dueno), ...ajustes } };
  }, [dueno, hoy, catalogo]);

  const perfil = plan.data?.profile;
  if (plan.isPending || medidas.isPending || gym === undefined) return undefined;
  if (!perfil || !gym) return null;

  const pesos = (medidas.data ?? []).map((m) => ({ dia: m.measured_on, kg: Number(m.weight_kg) })).sort((a, b) => a.dia.localeCompare(b.dia));
  const recientes = pesos.filter((p) => p.dia >= sumarDias(hoy, -27));
  const span = recientes.length >= 2 ? (Date.parse(recientes.at(-1)!.dia) - Date.parse(recientes[0]!.dia)) / 864e5 : 0;
  const pendiente = span >= 7 ? tendenciaPeso(recientes) : null;

  const r = progresoCombinado({ entradas: gym.entradas, pesos: [], desde: gym.desde, hasta: gym.hasta,
    op: { pesoCorporal: pesos.at(-1)?.kg ?? null, pctPesoCorporal: gym.ajustes.pctPesoCorporal } });
  const rm = extremos(r.semanas.map((s) => s.e1rm));
  const hace28 = gym.hasta - 28 * 864e5;
  const sesiones = new Set(gym.entradas.filter((e) => e.fecha >= hace28).map((e) => e.sesionId)).size;

  return {
    objetivo: NOMBRE_OBJETIVO[perfil.objective],
    v: veredicto({
      objetivo: perfil.objective, pesoKg: pesos.at(-1)?.kg ?? null, kgSemana: pendiente === null ? null : pendiente * 7,
      fuerza: rm && rm.primero > 0 ? rm.ultimo / rm.primero - 1 : null,
      entrenosSemana: Math.round((sesiones / 4) * 2) / 2, objetivoDias: gym.ajustes.objetivoDias,
      cuerpo: tendenciaCuerpo((medidas.data ?? []).map((m) => composicion(m)).filter((c): c is Composicion => c !== null), hoy),
    }),
  };
}

/** Progreso: el objetivo, el veredicto y un punto por cada cosa que se ha mirado. */
export function TarjetaVeredicto() {
  const d = useVeredicto();
  if (d === undefined) return null;
  if (d === null) {
    return (
      <Link to="/comida?ver=plan" className="tarjeta veredicto veredicto-sin">
        <span className="sec">Objetivo</span>
        <b>Calcula tu plan en Comida para saber si vas bien</b>
        <Icono n="der" />
      </Link>
    );
  }
  return (
    <section className={`tarjeta veredicto veredicto-${d.v.estado}`} aria-labelledby="veredicto">
      <p className="sec">Objetivo: {d.objetivo}</p>
      <h2 id="veredicto" className="veredicto-titulo">{d.v.titulo}</h2>
      <ul className="veredicto-puntos">
        {d.v.puntos.map((p) => (
          <li key={p.texto} className={`punto-${p.tipo}`}><Icono n={p.tipo === "ok" ? "check" : "aviso"} tam={18} />{p.texto}</li>
        ))}
      </ul>
    </section>
  );
}
