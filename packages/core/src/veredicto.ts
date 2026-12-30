import type { TendenciaCuerpo } from "./cuerpo";
import { numero } from "./formato";
import type { ObjetivoPlan } from "./plan";

/** El objetivo del plan de comida es el de toda la app. */
export const NOMBRE_OBJETIVO: Record<ObjetivoPlan, string> = { lose: "Perder peso", maintain: "Mantener el peso", gain: "Ganar peso" };

export interface DatosVeredicto {
  objetivo: ObjetivoPlan;
  /** Último peso; sin él no se juzga el ritmo (va en % del peso por semana). */
  pesoKg: number | null;
  /** Tendencia del peso en kg por semana (null si no hay pesadas suficientes). */
  kgSemana: number | null;
  /** Cambio relativo del 1RM estimado del ejercicio principal (0,05 = +5 %), null sin datos. */
  fuerza: number | null;
  /** Media de entrenos por semana en las últimas semanas. */
  entrenosSemana: number;
  objetivoDias: number;
  /** Grasa y masa magra de las últimas seis semanas; null o ausente sin medidas de grasa suficientes. */
  cuerpo?: TendenciaCuerpo | null;
}

export type Estado = "bien" | "atento" | "revisar";
export interface PuntoVeredicto { tipo: "ok" | "aviso"; texto: string }
export interface Veredicto { estado: Estado; titulo: string; puntos: PuntoVeredicto[] }

const TITULO: Record<Estado, string> = { bien: "Vas bien", atento: "Hay algo que ajustar", revisar: "Revisa tu plan" };
const kg = (x: number) => `${numero(Math.abs(x), 1)} kg por semana`;
const pct = (x: number) => `${numero(Math.abs(x) * 100, 0)} %`;

/**
 * ¿Va bien la persona hacia su objetivo?. Tres puntos, cada uno con su frase:
 * - ritmo del peso en % por semana: perder entre 0,25 y 1 %, ganar entre 0,1 y 0,5 % y mantener dentro de ±0,25 %
 *   (rangos habituales para cambiar grasa sin perder músculo o ganarlo sin coger grasa de más);
 * - con la báscula, qué pasa con la grasa y con la masa magra: al perder, que baje la grasa y no la magra; al
 *   ganar, que suba la magra más que la grasa; al mantener, que ninguna se vaya;
 * - fuerza: al perder peso basta con mantenerla (caída de menos del 5 %); al ganar o mantener, que no caiga;
 * - constancia: los días de entreno por semana frente a los que se propone.
 * «Revisar» si el peso va al revés del objetivo; «atento» si algo se sale de lo esperado; si no, «bien».
 */
export function veredicto(d: DatosVeredicto): Veredicto {
  const puntos: PuntoVeredicto[] = [];
  let revisar = false;
  const ok = (texto: string) => puntos.push({ tipo: "ok", texto });
  const aviso = (texto: string, grave = false) => { puntos.push({ tipo: "aviso", texto }); revisar ||= grave; };

  if (d.kgSemana !== null && d.pesoKg) {
    const p = (d.kgSemana / d.pesoKg) * 100;
    const sube = d.kgSemana > 0;
    if (d.objetivo === "lose") {
      if (p <= -1) aviso(`Bajas ${kg(d.kgSemana)}: más rápido de lo recomendable, puedes perder músculo.`);
      else if (p <= -0.25) ok(`Bajas ${kg(d.kgSemana)}, a buen ritmo.`);
      else if (p < 0.1) aviso(`Tu peso apenas baja (${kg(d.kgSemana)}).`);
      else aviso(`Tu peso sube ${kg(d.kgSemana)} y tu objetivo es bajar.`, true);
    } else if (d.objetivo === "gain") {
      if (p >= 0.5) aviso(`Subes ${kg(d.kgSemana)}: más rápido de lo que se aprovecha en músculo.`);
      else if (p >= 0.1) ok(`Subes ${kg(d.kgSemana)}, a buen ritmo.`);
      else if (p > -0.1) aviso(`Tu peso apenas sube (${kg(d.kgSemana)}).`);
      else aviso(`Tu peso baja ${kg(d.kgSemana)} y tu objetivo es subir.`, true);
    } else if (Math.abs(p) <= 0.25) ok("Tu peso se mantiene estable.");
    else aviso(`Tu peso ${sube ? "sube" : "baja"} ${kg(d.kgSemana)}.`, Math.abs(p) > 0.75);
  }

  if (d.cuerpo) {
    const { grasaKg: g, magraKg: m } = d.cuerpo;
    const semanas = Math.max(1, Math.round(d.cuerpo.dias / 7));
    const en = `en ${semanas} ${semanas === 1 ? "semana" : "semanas"}`;
    const kgs = (x: number) => `${numero(Math.abs(x), 1)} kg`;
    if (d.objetivo === "lose") {
      if (g.sentido === "baja") ok(`Pierdes ${kgs(g.diferencia)} de grasa ${en}.`);
      else aviso(g.sentido === "sube" ? `Tu grasa sube ${kgs(g.diferencia)} ${en}.` : `Tu grasa no baja ${en}.`);
      if (m.sentido === "baja") aviso(`Pierdes ${kgs(m.diferencia)} de masa magra ${en}: cuida la proteína y la fuerza.`);
      else ok("Conservas tu masa magra.");
    } else if (d.objetivo === "gain") {
      if (m.sentido === "sube") ok(`Ganas ${kgs(m.diferencia)} de masa magra ${en}.`);
      else aviso(`Tu masa magra no sube ${en}.`);
      if (g.sentido === "sube" && g.diferencia > m.diferencia) aviso(`Ganas más grasa (${kgs(g.diferencia)}) que masa magra.`);
    } else {
      if (g.sentido === "sube") aviso(`Tu grasa sube ${kgs(g.diferencia)} ${en}.`);
      if (m.sentido === "baja") aviso(`Pierdes ${kgs(m.diferencia)} de masa magra ${en}.`);
      if (g.sentido === "baja" && m.sentido !== "baja") ok(`Pierdes ${kgs(g.diferencia)} de grasa sin perder masa magra.`);
      else if (g.sentido !== "sube" && m.sentido !== "baja") ok("Tu grasa y tu masa magra se mantienen.");
    }
  }

  if (d.fuerza !== null) {
    if (d.fuerza < -0.05) aviso(`Tu fuerza baja un ${pct(d.fuerza)}: cuida la proteína y el descanso.`);
    else if (d.fuerza > 0.02) ok(`Tu fuerza sube un ${pct(d.fuerza)}.`);
    else ok("Mantienes la fuerza.");
  }

  const dias = numero(d.entrenosSemana, d.entrenosSemana % 1 ? 1 : 0);
  if (d.entrenosSemana >= d.objetivoDias - 0.25) ok(`Entrenas ${dias} ${d.entrenosSemana === 1 ? "día" : "días"} por semana, como te propones.`);
  else aviso(`Entrenas ${dias} ${d.entrenosSemana === 1 ? "día" : "días"} por semana de los ${d.objetivoDias} que te propones.`);

  const estado: Estado = revisar ? "revisar" : puntos.some((x) => x.tipo === "aviso") ? "atento" : "bien";
  return { estado, titulo: TITULO[estado], puntos };
}
