import {
  calcularResumen, claveResumen, fechaLocal, periodoAnterior, type PeriodoResumen, type Resumen, resumenNuevo, sumarDias,
} from "@opengains/core";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { actividadesEntre } from "../cardio/datos";
import { useDiasProgreso, useResumenProgreso, useYo } from "../comida/datos";
import { ajustesPorDefecto, db } from "../db/db";
import { entradasEntre } from "../db/estadisticas";
import { useEstado } from "../estado";
import { useDuenoDelMovil } from "../lib/peso";
import { consultaNutricion } from "../servicios/consultas";

const CLAVE_VISTOS = "resumenesVistos";
const medianoche = (dia: string) => new Date(`${dia}T00:00:00`).getTime();
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;

/** Día y hora locales de ahora (las 20:00 del último día abren cada resumen). */
export function ahora() {
  const d = new Date();
  return { dia: fechaLocal(d), hora: d.getHours() };
}

export const useResumenesVistos = () =>
  useLiveQuery(async () => new Set(((await db.meta.get(CLAVE_VISTOS))?.valor as string[] | undefined) ?? []), []);

export async function marcarVisto(p: PeriodoResumen) {
  await db.transaction("rw", db.meta, async () => {
    const vistos = ((await db.meta.get(CLAVE_VISTOS))?.valor as string[] | undefined) ?? [];
    const clave = claveResumen(p);
    // Basta con los últimos: Inicio solo avisa de los de estos días.
    if (!vistos.includes(clave)) await db.meta.put({ clave: CLAVE_VISTOS, valor: [...vistos, clave].slice(-40) });
  });
}

/** El resumen recién abierto del que avisa Inicio (null si no hay ninguno sin ver; undefined mientras carga). */
export function useResumenNuevo(): PeriodoResumen | null | undefined {
  const vistos = useResumenesVistos();
  if (!vistos) return undefined;
  const { dia, hora } = ahora();
  return resumenNuevo(dia, hora, vistos);
}

/** Primer día con algo del gym o de actividad de la dueña del móvil: antes no hay resúmenes que ofrecer. */
export function usePrimerDia(): string | null | undefined {
  const dueno = useDuenoDelMovil();
  return useLiveQuery(async () => {
    if (!dueno) return null;
    const [s, a] = await Promise.all([
      db.sesiones.where("[perfilId+inicio]").between([dueno, -Infinity], [dueno, Infinity]).filter((x) => !x.borrado && x.estado === "terminada").first(),
      db.actividades.where("[perfilId+inicio]").between([dueno, -Infinity], [dueno, Infinity]).filter((x) => !x.borrado).first(),
    ]);
    const t = Math.min(s?.inicio ?? Infinity, a?.inicio ?? Infinity);
    return Number.isFinite(t) ? fechaLocal(new Date(t)) : null;
  }, [dueno]);
}

/**
 * Las cifras de un resumen, calculadas al abrirlo: el gym y la actividad de la dueña del móvil (con el periodo
 * anterior para comparar y todo lo de antes para los récords), los días de comida y las pesadas de su cuenta. Si el
 * servicio de nutrición no responde, el resumen sale sin comida ni peso. `undefined` mientras carga.
 */
export function useResumen(p: PeriodoResumen): Resumen | undefined {
  const { catalogo } = useEstado();
  const dueno = useDuenoDelMovil();
  const yo = useYo();
  const uid = yo.data?.id;
  const hoy = fechaLocal();
  const fin = p.fin < hoy ? p.fin : hoy;
  const dias = Math.min(366, diasEntre(p.inicio, fin));
  const comidas = useDiasProgreso(uid, dias, fin);
  const resumen = useResumenProgreso(uid, dias, fin);
  const pesos = useQuery({ ...consultaNutricion("/weight", { params: { query: { user_id: uid ?? "" } } }), enabled: !!uid });
  const anterior = periodoAnterior(p);
  const local = useLiveQuery(async () => {
    if (dueno === undefined) return undefined;
    if (!dueno) return { sesiones: [], entradas: [], actividades: [], pct: 0 };
    const desde = medianoche(anterior.inicio), hasta = medianoche(sumarDias(p.fin, 1));
    const [sesiones, entradas, actividades, ajustes] = await Promise.all([
      db.sesiones.where("[perfilId+inicio]").between([dueno, desde], [dueno, hasta], true, false).filter((s) => !s.borrado && s.estado === "terminada").toArray(),
      entradasEntre(dueno, 0, hasta, catalogo),
      actividadesEntre(dueno, desde, hasta),
      db.ajustes.get(dueno),
    ]);
    return { sesiones, entradas, actividades, pct: { ...ajustesPorDefecto(dueno), ...ajustes }.pctPesoCorporal };
  }, [dueno, p.inicio, p.fin, catalogo]);

  // Sin cuenta de nutrición (o sin conexión) no se espera a la comida.
  const esperaNutricion = yo.isPending || (!!uid && (comidas.isPending || resumen.isPending || pesos.isPending));
  if (!local || esperaNutricion) return undefined;
  const listaPesos = (pesos.data ?? []).map((m) => ({ dia: m.measured_on, kg: Number(m.weight_kg) }));
  return calcularResumen({
    periodo: p,
    sesiones: local.sesiones.map((s) => {
      const d = new Date(s.inicio);
      return { id: s.id, dia: fechaLocal(d), hora: d.getHours(), segundos: s.fin ? (s.fin - s.inicio) / 1000 : 0 };
    }),
    entradas: local.entradas,
    actividades: local.actividades.map((a) => ({
      dia: fechaLocal(new Date(a.inicio)), deporte: a.deporte, segundos: a.fuente === "manual" ? a.duracion : a.enMovimiento || a.duracion,
      metros: a.distancia, desnivel: a.desnivel,
    })),
    comidas: (comidas.data ?? []).map((c) => ({
      dia: c.day, kcal: Number(c.calories), proteina: Number(c.protein), objetivo: c.calorie_goal ? Number(c.calorie_goal) : null,
    })),
    tolerancia: Number(resumen.data?.calorie_goal_tolerance ?? 0.1),
    pesos: listaPesos,
    op: { pesoCorporal: [...listaPesos].sort((a, b) => a.dia.localeCompare(b.dia)).at(-1)?.kg ?? null, pctPesoCorporal: local.pct },
  }, fin);
}
