import { enVivo, terminarGrabacion, textoAvisoKm, uuidv7, type Grabacion, type PuntoGps } from "@opengains/core";
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { db } from "../db/db";
import { hablar } from "../lib/voz";
import { useEstado } from "../estado";
import { sincronizar } from "../sync/sync";

const SIN_PUNTOS: PuntoGps[] = [];
const puntosDe = (id: string) => db.puntosGrabacion.where("grabacionId").equals(id);

export async function iniciarGrabacion(perfilId: string) {
  return db.transaction("rw", db.grabaciones, async () => {
    const anterior = await db.grabaciones.where("perfilId").equals(perfilId).first();
    if (anterior) return anterior;
    const g: Grabacion = { id: uuidv7(), perfilId, deporte: "carrera", inicio: Date.now(), pausas: [], pausadaDesde: null, kmAvisados: 0 };
    await db.grabaciones.add(g);
    return g;
  });
}

export async function cambiarPausa(id: string, pausar: boolean) {
  await db.transaction("rw", db.grabaciones, async () => {
    const g = await db.grabaciones.get(id);
    if (!g || pausar === (g.pausadaDesde !== null)) return;
    const ahora = Date.now();
    if (g.pausadaDesde === null) await db.grabaciones.update(id, { pausadaDesde: ahora });
    else await db.grabaciones.update(id, { pausas: [...g.pausas, [g.pausadaDesde, ahora]], pausadaDesde: null });
  });
}

export async function cerrarGrabacion(id: string, pesoKg: number | null, descartar = false) {
  const salida = await db.transaction("rw", [db.grabaciones, db.puntosGrabacion, db.actividades, db.trazados], async () => {
    const g = await db.grabaciones.get(id);
    if (!g) return (await db.actividades.get(id)) ?? null;
    const puntos = await puntosDe(id).toArray();
    const r = descartar ? null : terminarGrabacion(g, puntos, Math.max(Date.now(), puntos.at(-1)?.t ?? g.inicio), pesoKg);
    if (!descartar && !r) return null;
    if (r) {
      await db.actividades.add(r.actividad);
      await db.trazados.add(r.trazado);
    }
    await puntosDe(id).delete();
    await db.grabaciones.delete(id);
    return r?.actividad ?? null;
  });
  if (salida) void sincronizar();
  return salida;
}

async function guardarPunto(id: string, { coords, timestamp: t }: GeolocationPosition) {
  await db.transaction("rw", db.grabaciones, db.puntosGrabacion, async () => {
    const g = await db.grabaciones.get(id);
    if (!g || g.pausadaDesde !== null || t < (g.pausas.at(-1)?.[1] ?? g.inicio)) return;
    const ultimo = await puntosDe(id).last();
    if (ultimo && ultimo.t >= t) return;
    await db.puntosGrabacion.add({ grabacionId: id, t, lat: coords.latitude, lon: coords.longitude, ele: coords.altitude, precision: coords.accuracy });
  });
}

function useGps(id: string | undefined, pausada: boolean, reintento: number) {
  const [error, setError] = useState("");
  useEffect(() => {
    setError("");
    if (!id || pausada) return;
    if (!navigator.geolocation) { setError("Ubicación no disponible"); return; }
    let vivo = true;
    const reloj = navigator.geolocation.watchPosition((pos) => {
      if (!vivo) return;
      setError("");
      void guardarPunto(id, pos).catch(() => { if (vivo) setError("No se pudo guardar la posición"); });
    }, (e) => {
      if (vivo) setError(e.code === 1 ? "Permiso de ubicación denegado" : "Sin señal de ubicación");
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 });
    return () => { vivo = false; navigator.geolocation.clearWatch(reloj); };
  }, [id, pausada, reintento]);
  return error;
}

function usePantallaEncendida(id: string | undefined) {
  useEffect(() => {
    if (!id || !navigator.wakeLock) return;
    let vivo = true;
    let pidiendo = false;
    let bloqueo: WakeLockSentinel | undefined;
    const pedir = async () => {
      if (pidiendo || (bloqueo && !bloqueo.released) || document.visibilityState !== "visible") return;
      pidiendo = true;
      try {
        const nuevo = await navigator.wakeLock.request("screen");
        if (vivo) bloqueo = nuevo;
        else await nuevo.release();
      } catch { /* El navegador puede rechazarlo cuando la app pasa a segundo plano. */ }
      finally { pidiendo = false; }
    };
    void pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => {
      vivo = false;
      document.removeEventListener("visibilitychange", pedir);
      void bloqueo?.release().catch(() => {});
    };
  }, [id]);
}

const Contexto = createContext<{
  grabacion: Grabacion | null | undefined;
  puntos: readonly PuntoGps[];
  cifras: ReturnType<typeof enVivo> | null;
  errorGps: string;
  reintentar: () => void;
} | null>(null);

export function ProveedorGrabacion({ children }: { children: ReactNode }) {
  const { perfilId, ajustes } = useEstado();
  const grabacion = useLiveQuery(() => db.grabaciones.where("perfilId").equals(perfilId).first().then((g) => g ?? null), [perfilId]);
  const actual = grabacion?.perfilId === perfilId ? grabacion : grabacion === undefined ? undefined : null;
  const id = actual?.id;
  const puntos = useLiveQuery<PuntoGps[]>(() => id ? puntosDe(id).toArray() : SIN_PUNTOS, [id]) ?? SIN_PUNTOS;
  const delId = puntos[0] && "grabacionId" in puntos[0] && puntos[0].grabacionId !== id ? SIN_PUNTOS : puntos;
  const [reintento, setReintento] = useState(0);
  const errorGps = useGps(id, actual?.pausadaDesde != null, reintento);
  usePantallaEncendida(id);
  const cifras = useMemo(() => actual ? enVivo(delId, actual, Date.now()) : null, [delId, actual]);
  const km = cifras?.ultimoKm;
  const voz = ajustes.voz;
  useEffect(() => {
    if (!id || !km || km.km <= (actual?.kmAvisados ?? 0)) return;
    void db.transaction("rw", db.grabaciones, async () => {
      const g = await db.grabaciones.get(id);
      if (!g || km.km <= g.kmAvisados) return false;
      await db.grabaciones.update(id, { kmAvisados: km.km });
      return true;
    }).then((nuevo) => { if (nuevo && voz) hablar(textoAvisoKm(km.km, km.ritmo, km.total)); }).catch(() => {});
  }, [id, actual?.kmAvisados, km, voz]);

  return <Contexto value={{ grabacion: actual, puntos: delId, cifras, errorGps, reintentar: () => setReintento((n) => n + 1) }}>{children}</Contexto>;
}

export const useGrabacion = () => use(Contexto)!;
