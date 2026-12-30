import {
  type Ejercicio, type EstadoLiga, estadoLiga, type FaltaLiga, type MedidaLiga, nombreRango, numero, type PersonaLiga,
} from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import type { Ajustes } from "../../db/db";
import { useEstado } from "../../estado";
import { useConPeso } from "../../lib/peso";
import { sesionesPorEjercicio } from "../principales";
import { useSexoDe } from "../tresd/cuerpo";

/** Con quién se compara: la persona activa o, en pareja, la que se diga. Null si no se sabe su peso: sin él no hay ligas. */
export function usePersonaLiga(de?: { perfilId: string; ajustes: Ajustes }): PersonaLiga | null {
  const activa = useEstado(), sexoDe = useSexoDe(), conPeso = useConPeso();
  const { perfilId, ajustes } = de ?? activa;
  const pesoCorporal = conPeso(perfilId, ajustes).pesoCorporal;
  const sexo = sexoDe(perfilId, ajustes);
  return useMemo(() => (pesoCorporal ? { sexo, pesoCorporal } : null), [sexo, pesoCorporal]);
}

const cuanto = (n: number, uno: string, varios: string) => `${n === 1 ? "falta" : "faltan"} ${numero(n)} ${n === 1 ? uno : varios}`;

/** «faltan 5 kg», para la etiqueta del entreno. */
export const faltaCorta = ({ cantidad: n, unidad }: FaltaLiga) =>
  unidad === "ayuda" ? `quita ${numero(n)} kg` : unidad === "kg" ? cuanto(n, "kg", "kg") : unidad === "s" ? cuanto(n, "s", "s") : cuanto(n, "rep", "reps");

/** Que «Oro II» no se parta en dos líneas. */
const junto = (rango: number) => nombreRango(rango).replace(" ", "\u00a0");

/** «Te faltan 5 kg para Oro I». */
export function faltaLarga({ cantidad: n, unidad, rango }: FaltaLiga): string {
  if (unidad === "ayuda") return `Quita ${numero(n)} kg de ayuda para ${junto(rango)}`;
  return `Te ${unidad === "kg" ? cuanto(n, "kg", "kg") : unidad === "s" ? cuanto(n, "segundo", "segundos") : cuanto(n, "repetición", "repeticiones")} para ${junto(rango)}`;
}

export interface LigaDeEjercicio { ejercicio: Ejercicio; medida: MedidaLiga; estado: EstadoLiga }

/** Las ligas de la persona activa: primero las más altas y, al final, las que están en pausa. */
export function useLigas(): LigaDeEjercicio[] | undefined {
  const { perfilId, catalogo } = useEstado();
  const persona = usePersonaLiga();
  return useLiveQuery(async () => {
    const { ligas } = catalogo;
    if (!ligas || !persona) return [];
    const ahora = Date.now();
    return (await sesionesPorEjercicio(perfilId, catalogo)).flatMap(({ ejercicio, sesiones }): LigaDeEjercicio[] => {
      const medida = ligas.ejercicios[ejercicio.id];
      const estado = estadoLiga(medida, ligas.anclas, persona, sesiones, ahora, ejercicio.material);
      return medida && estado ? [{ ejercicio, medida, estado }] : [];
    }).sort((a, b) => (b.estado.actual?.rango ?? -1) - (a.estado.actual?.rango ?? -1) || b.estado.maxima.rango - a.estado.maxima.rango
      || a.ejercicio.nombre.localeCompare(b.ejercicio.nombre, "es"));
  }, [perfilId, catalogo, persona]);
}

/** Los percentiles son de FitnessVolt, que pide un enlace visible donde salgan. */
export const FuenteLigas = () => <>Datos: <a href="https://fitnessvolt.com/strength-standards/" target="_blank" rel="noopener">FitnessVolt</a> (CC BY 4.0).</>;

export const imagenCasco = (rango: number) => `/cascos/casco-${rango}.webp`;

/** El casco de un rango. El nombre va siempre al lado, así que la imagen no se lee. */
export function Casco({ rango, tam, apagado }: { rango: number; tam: number; apagado?: boolean }) {
  return <img className={`casco ${apagado ? "apagado" : ""}`} src={imagenCasco(rango)} alt="" width={tam} height={tam} decoding="async" draggable={false} />;
}
