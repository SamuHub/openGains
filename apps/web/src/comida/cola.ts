import { encolar, encolarPesada, type Operacion, type PesadaPendiente } from "@opengains/core";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { clienteConsultas } from "../servicios/consultas";
import { ErrorNutricion, nutricion, pedir } from "../servicios/nutricion";
import type { DiaComidas } from "./datos";

/**
 * Cola de comidas guardadas sin conexión, en localStorage por cuenta. Se envía en orden al volver la
 * conexión; las nuevas llevan su id del móvil y el servicio no las duplica si llegan dos veces.
 */
const PREFIJO = "opengains-comida-cola";
const clave = (uid: string) => `${PREFIJO}:${uid}`;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key?.startsWith(PREFIJO)) avisar(); });

export function leerCola(uid: string): Operacion[] {
  try {
    return JSON.parse(localStorage.getItem(clave(uid)) ?? "[]") as Operacion[];
  } catch {
    return [];
  }
}
function guardarCola(uid: string, cola: Operacion[]) {
  if (cola.length) localStorage.setItem(clave(uid), JSON.stringify(cola));
  else localStorage.removeItem(clave(uid));
  avisar();
}

/** Guarda una operación para enviarla en cuanto se pueda. */
export function encolarComida(uid: string, op: Operacion) {
  guardarCola(uid, encolar(leerCola(uid), op));
  void sincronizarCola(uid);
}

/** Quita una operación fallida (la comida vuelve a verse como está en el servidor). */
export const descartarOperacion = (uid: string, comida: string) => guardarCola(uid, leerCola(uid).filter((o) => o.comida !== comida));

/** ¿Un fallo de guardado se arregla esperando? Sin conexión o servidor caído: sí; datos rechazados: no. */
export const esperable = (e: unknown) => e instanceof ErrorNutricion && (e.sinConexion || e.estado >= 500 || e.estado === 408 || e.estado === 429);

async function enviar(uid: string, op: Operacion) {
  const ruta = { params: { path: { meal_id: op.comida }, query: { user_id: uid } } };
  if (op.tipo === "crear") await pedir(nutricion.POST("/meals", { body: op.cuerpo as never }));
  else if (op.tipo === "editar") await pedir(nutricion.PUT("/meals/{meal_id}", { ...ruta, body: op.cuerpo as never }));
  else await pedir(nutricion.DELETE("/meals/{meal_id}", ruta));
}

/** Quita una comida eliminada de lo ya cargado: si no, reaparece hasta que llega la lista nueva y se vuelve a pedir su detalle, que ya no existe. */
function olvidar(comida: string) {
  clienteConsultas.setQueriesData<Partial<DiaComidas>>({ queryKey: ["nutricion", "meals"] }, (d) => (d?.meals ? { ...d, meals: d.meals.filter((m) => m.id !== comida) } : d));
  clienteConsultas.removeQueries({ queryKey: ["nutricion", "meals"], predicate: (c) => JSON.stringify(c.queryKey).includes(comida) });
}

/** Tras enviar `op`: se quita, salvo que mientras tanto haya cambiado (una nueva que ya existe pasa a edición). */
function hecha(uid: string, op: Operacion) {
  const cola = leerCola(uid);
  const actual = cola.find((o) => o.comida === op.comida);
  if (!actual) return;
  if (JSON.stringify(actual) === JSON.stringify(op)) guardarCola(uid, cola.filter((o) => o !== actual));
  else if (op.tipo === "crear" && actual.tipo === "crear") guardarCola(uid, cola.map((o) => (o === actual ? { ...o, tipo: "editar" as const } : o)));
}

const enMarcha = new Set<string>();

export async function sincronizarCola(uid: string) {
  if (enMarcha.has(uid) || (typeof navigator !== "undefined" && !navigator.onLine)) return;
  enMarcha.add(uid);
  let cambios = false;
  try {
    for (;;) {
      const op = leerCola(uid).find((o) => !o.error);
      if (!op) break;
      try {
        await enviar(uid, op);
        if (op.tipo === "eliminar") olvidar(op.comida);
        hecha(uid, op);
        cambios = true;
      } catch (e) {
        if (esperable(e) || !(e instanceof ErrorNutricion)) break;
        // Eliminar algo que ya no existe es haberlo eliminado.
        if (op.tipo === "eliminar" && e.estado === 404) { olvidar(op.comida); hecha(uid, op); cambios = true; continue; }
        guardarCola(uid, leerCola(uid).map((o) => (o.comida === op.comida ? { ...o, error: e.message } : o)));
      }
    }
  } finally {
    enMarcha.delete(uid);
    if (cambios) await clienteConsultas.invalidateQueries({ queryKey: ["nutricion"] });
  }
}

/**
 * Pesadas guardadas sin conexión, aparte de las comidas: el cuerpo entero de `PUT /weight`, uno por día. El
 * servicio guarda una medida por día, así que reenviarla no duplica nada.
 */
const PREFIJO_PESADAS = "opengains-pesadas-cola";
const clavePesadas = (uid: string) => `${PREFIJO_PESADAS}:${uid}`;

function leerPesadas(uid: string): PesadaPendiente[] {
  try {
    return JSON.parse(localStorage.getItem(clavePesadas(uid)) ?? "[]") as PesadaPendiente[];
  } catch {
    return [];
  }
}
function guardarPesadas(uid: string, cola: PesadaPendiente[]) {
  if (cola.length) localStorage.setItem(clavePesadas(uid), JSON.stringify(cola));
  else localStorage.removeItem(clavePesadas(uid));
}

/** Guarda una pesada para enviarla en cuanto se pueda. */
export function encolarPesadaCuenta(uid: string, pesada: PesadaPendiente) {
  guardarPesadas(uid, encolarPesada(leerPesadas(uid), pesada));
  void sincronizarPesadas(uid);
}

async function sincronizarPesadas(uid: string) {
  const marca = `pesadas:${uid}`;
  if (enMarcha.has(marca) || (typeof navigator !== "undefined" && !navigator.onLine)) return;
  enMarcha.add(marca);
  let cambios = false;
  try {
    for (const pesada of leerPesadas(uid)) {
      try {
        await pedir(nutricion.PUT("/weight", { body: { ...pesada, user_id: uid } as never }));
      } catch (e) {
        if (esperable(e) || !(e instanceof ErrorNutricion)) break;
        // Rechazada por el servicio (los rangos ya se comprueban al escribirla): no se arregla reintentando.
      }
      // Se quita si no ha cambiado mientras tanto; si se ha vuelto a pesar ese día, queda la nueva.
      guardarPesadas(uid, leerPesadas(uid).filter((p) => JSON.stringify(p) !== JSON.stringify(pesada)));
      cambios = true;
    }
  } finally {
    enMarcha.delete(marca);
    if (cambios) await clienteConsultas.invalidateQueries({ queryKey: ["nutricion", "weight"] });
  }
}

const cuentasCon = (prefijo: string) =>
  Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => !!k?.startsWith(`${prefijo}:`)).map((k) => k.slice(prefijo.length + 1));
const cuentasConCola = () => cuentasCon(PREFIJO);

/** Envía las colas (comidas y pesadas) al abrir la app, al volver la conexión o la app al frente, y cada 30 s mientras quede algo. */
export function SincronizarComida() {
  useEffect(() => {
    const todas = () => {
      cuentasConCola().forEach((uid) => void sincronizarCola(uid));
      cuentasCon(PREFIJO_PESADAS).forEach((uid) => void sincronizarPesadas(uid));
    };
    todas();
    const visible = () => { if (!document.hidden) todas(); };
    window.addEventListener("online", todas);
    document.addEventListener("visibilitychange", visible);
    const t = window.setInterval(todas, 30_000);
    return () => { window.removeEventListener("online", todas); document.removeEventListener("visibilitychange", visible); clearInterval(t); };
  }, []);
  return null;
}

/** La cola de una cuenta, reactiva. */
export function useCola(uid: string | undefined): Operacion[] {
  const k = uid ? clave(uid) : "";
  const texto = useSyncExternalStore(useCallback((f: () => void) => { oyentes.add(f); return () => oyentes.delete(f); }, []), () => (k ? localStorage.getItem(k) : null));
  try {
    return texto ? (JSON.parse(texto) as Operacion[]) : [];
  } catch {
    return [];
  }
}

/** ¿Queda en este móvil algo de la comida o del peso sin mandar? */
export const hayComidaPendiente = () => Object.keys(localStorage).some((k) => k.startsWith(PREFIJO) || k.startsWith(PREFIJO_PESADAS));
