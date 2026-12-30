import {
  type Actividad, basal, type DiaGasto, type DiaPasos, type Ecuacion, fechaLocal, gastoActividad, gastoAndar, gastoEntrenos,
  mantenimientoEstimado, mantenimientoMedido, sumarDias, VIDA_DIARIA, type VidaDiaria,
} from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "../db/db";
import { resumenSesiones, type TipoSesion } from "../db/estadisticas";
import { useEstado } from "../estado";
import { useDuenoDelMovil } from "../lib/peso";
import { useDiasPasosOSinSalud } from "../servicios/iphone";

/**
 * Lo registrado por la dueña del móvil para medir el gasto de cada día: sesiones del gym, actividades y pasos
 * de Salud. Todo es local o de la API, así que el recalculado del plan lo hace la web.
 */
export interface Registros {
  sesiones: { dia: string; minutos: number; tipo: TipoSesion }[];
  actividades: Actividad[];
  /** null si no hay Salud (sin conexión, sin cuenta o con error): esos días cuentan sin pasos. */
  pasos: DiaPasos[] | null;
  /** Primer día con algo registrado en la app (hoy si no hay nada). */
  primerDia: string;
}

const medianoche = (dia: string) => new Date(`${dia}T00:00:00`).getTime();
const diaDe = (ms: number) => fechaLocal(new Date(ms));

/** Registros de los días `desde`…`hasta`; undefined mientras carga. */
export function useRegistros(desde: string, hasta: string): Registros | undefined {
  const { catalogo } = useEstado();
  const dueno = useDuenoDelMovil();
  const inicio = medianoche(desde), fin = medianoche(sumarDias(hasta, 1));
  const pasos = useDiasPasosOSinSalud(desde, hasta);
  const locales = useLiveQuery(async () => {
    if (!dueno) return null;
    const [tipos, sesiones, actividades, primeraSesion, primeraActividad] = await Promise.all([
      resumenSesiones(dueno, catalogo, inicio, fin),
      db.sesiones.where("[perfilId+inicio]").between([dueno, inicio], [dueno, fin], true, false).toArray(),
      db.actividades.where("[perfilId+inicio]").between([dueno, inicio], [dueno, fin], true, false).filter((a) => !a.borrado).toArray(),
      db.sesiones.where("[perfilId+inicio]").between([dueno, -Infinity], [dueno, Infinity]).first(),
      db.actividades.where("[perfilId+inicio]").between([dueno, -Infinity], [dueno, Infinity]).first(),
    ]);
    const tipo = new Map(tipos.map((t) => [t.id, t.tipo]));
    const primeros = [primeraSesion?.inicio, primeraActividad?.inicio].filter((x): x is number => x !== undefined);
    return {
      sesiones: sesiones.filter((s) => s.fin && tipo.has(s.id)).map((s) => ({ dia: diaDe(s.inicio), minutos: (s.fin! - s.inicio) / 60_000, tipo: tipo.get(s.id)! })),
      actividades,
      primerDia: primeros.length ? diaDe(Math.min(...primeros)) : fechaLocal(),
    };
  }, [dueno, catalogo, inicio, fin]);
  return useMemo(() => {
    if (dueno === null) return { sesiones: [], actividades: [], pasos: null, primerDia: fechaLocal() };
    if (!locales || pasos === undefined) return undefined;
    return { ...locales, pasos };
  }, [dueno, locales, pasos]);
}

/** Gasto añadido de cada día con registros, con el peso dado. */
export function diasGasto(r: Registros, kg: number): DiaGasto[] {
  const dias = new Map<string, DiaGasto>();
  const de = (dia: string) => dias.get(dia) ?? dias.set(dia, { dia, entreno: 0, cardio: 0, andar: null }).get(dia)!;
  for (const s of r.sesiones) de(s.dia).entreno += gastoEntrenos([s], kg);
  for (const a of r.actividades) de(diaDe(a.inicio)).cardio += gastoActividad(a, kg);
  for (const p of r.pasos ?? []) de(p.dia).andar = gastoAndar(p.metrosAndados, kg);
  return [...dias.values()];
}

export interface PerfilGasto { edad: number; alturaCm: number; ecuacion: Ecuacion; vida: VidaDiaria; entrenosSemana: number; kg: number }

/** Ventana del gasto medio: los 28 días completos hasta ayer. */
export const ventanaGasto = (hoy = fechaLocal()) => ({ desde: sumarDias(hoy, -28), hasta: sumarDias(hoy, -1) });

/**
 * Mantenimiento de la cuenta: el gasto medio medido si hay 14 días o más, y si no la estimación con los entrenos por
 * semana. `medido` es null cuando aún no se puede medir; todo es undefined mientras cargan los registros.
 */
export function useMantenimiento(perfil: PerfilGasto | null): { kcal: number; medido: number | null } | null | undefined {
  const hoy = fechaLocal();
  const { desde, hasta } = ventanaGasto(hoy);
  const registros = useRegistros(desde, hasta);
  const clave = perfil && JSON.stringify(perfil);
  return useMemo(() => {
    if (!perfil) return null;
    if (!registros) return undefined;
    const b = basal({ pesoKg: perfil.kg, alturaCm: perfil.alturaCm, edad: perfil.edad, ecuacion: perfil.ecuacion });
    const vida = VIDA_DIARIA[perfil.vida];
    const medido = mantenimientoMedido({ dias: diasGasto(registros, perfil.kg), basal: b, vida, desde: registros.primerDia, hoy })?.kcal ?? null;
    return { kcal: medido ?? mantenimientoEstimado({ basal: b, vida, entrenosSemana: perfil.entrenosSemana, pesoKg: perfil.kg }), medido };
  }, [clave, registros, hoy]); // eslint-disable-line react-hooks/exhaustive-deps
}
