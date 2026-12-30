// Sincronización con la API. La app sigue siendo local-first: lee y escribe siempre en IndexedDB y esto
// sube y baja cambios cuando hay conexión. Sin servidor (desarrollo, sin cobertura) no pasa nada.
import {
  CLAVE_SYNC, type Cuenta, type EntregaPendiente, type HistorialCompartido, partirEnLotes, type Persona, porEntregar, type RegistroSync, type RespuestaBajada,
  TABLAS_SYNC, type TablaSync,
} from "@opengains/core";
import { useSyncExternalStore } from "react";
import { claveCompartido, type CompartidoGuardado } from "../db/acciones";
import { ajustesPorDefecto, db } from "../db/db";

// ------------------------------------------------------------------------------ estado visible

export type EstadoConexion = "comprobando" | "local" | "conectado" | "sin_conexion" | "sesion";
export interface EstadoSync {
  conexion: EstadoConexion;
  email: string | null;
  /** La cuenta tiene contraseña propia; null si no se sabe todavía. Con Cloudflare Access no hay nada que cambiar aquí. */
  propia: boolean | null;
  /** Perfil unido a la cuenta (el dueño del móvil). */
  perfilCuenta: string | null;
  ultima: number | null;
  personas: Persona[];
  entregas: EntregaPendiente[];
}
let estado: EstadoSync = { conexion: "comprobando", email: null, propia: null, perfilCuenta: null, ultima: null, personas: [], entregas: [] };
const oyentes = new Set<() => void>();
const fijar = (c: Partial<EstadoSync>) => { estado = { ...estado, ...c }; for (const o of oyentes) o(); };
export const useSync = () => useSyncExternalStore((o) => { oyentes.add(o); return () => oyentes.delete(o); }, () => estado);

// ------------------------------------------------------------------------------ llamadas a la API

class SinServidor extends Error {}
class SesionCaducada extends Error {}

export async function api<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${ruta}`, {
      method: cuerpo === undefined ? "GET" : "POST",
      headers: cuerpo === undefined ? {} : { "content-type": "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      credentials: "same-origin",
      // Con la sesión de Cloudflare Access caducada la respuesta es una redirección a su login.
      redirect: "manual",
      cache: "no-store",
    });
  } catch { throw new SinServidor(); }
  if (r.type === "opaqueredirect" || r.status === 401) {
    const propia = r.status === 401 && ((await r.json().catch(() => null)) as { propia?: boolean } | null)?.propia === true;
    fijar({ propia });
    throw new SesionCaducada();
  }
  // Sin API detrás (servidor estático): la app funciona solo en local.
  if (r.status === 404 && ruta === "/yo") throw new SinServidor();
  if (!r.headers.get("content-type")?.includes("application/json")) throw new SinServidor();
  if (!r.ok) throw new Error(`API ${ruta}: ${r.status}`);
  return (await r.json()) as T;
}

/**
 * A la pantalla de entrar. Con Cloudflare Access, recargar no basta: el service worker contesta con el index.html guardado y
 * la navegación nunca llega a Access. /api/ sí va a la red (sw.ts): Access pide el código y la API vuelve a esta pantalla.
 */
export function volverAEntrar() {
  location.assign(`${estado.propia ? "/entrar" : "/api/entrar"}?volver=${encodeURIComponent(location.pathname + location.search)}`);
}

// ------------------------------------------------------------------------------ cuenta y perfil

const meta = async <T>(clave: string) => (await db.meta.get(clave))?.valor as T | undefined;
const ponerMeta = (clave: string, valor: unknown) => db.meta.put({ clave, valor });

/** El dueño del móvil: el que entró con su nombre o, en móviles anteriores, el primer perfil creado. */
async function perfilDelMovil(): Promise<string | undefined> {
  const m = await meta<string>("perfilDelMovil");
  if (m && (await db.perfiles.get(m))) return m;
  return (await db.perfiles.toArray()).sort((a, b) => a.creado - b.creado)[0]?.id;
}

/**
 * Cambia el identificador de un perfil local por el de la cuenta, con todos sus datos. Sirve para el móvil
 * que se usó antes de tener cuenta y para la pareja creada por nombre que luego aparece en el directorio.
 */
export async function reasignarPerfil(viejo: string, nuevo: string, opciones: { ganaServidor?: boolean } = {}) {
  if (viejo === nuevo) return;
  const ahora = Date.now();
  // Al adoptar una cuenta, el nombre y los ajustes que ya tiene el servidor ganan a los de este móvil.
  const marcaPerfil = opciones.ganaServidor ? 0 : ahora;
  await db.transaction("rw", [db.perfiles, db.ajustes, db.sesiones, db.bloques, db.prefs, db.rutinas, db.carpetas, db.ejerciciosUsuario, db.actividades, db.trazados, db.grabaciones, db.meta], async () => {
    const p = await db.perfiles.get(viejo);
    if (p && !(await db.perfiles.get(nuevo))) await db.perfiles.put({ ...p, id: nuevo, actualizado: marcaPerfil });
    await db.perfiles.delete(viejo);
    const a = await db.ajustes.get(viejo);
    if (a && !(await db.ajustes.get(nuevo))) await db.ajustes.put({ ...a, perfilId: nuevo, actualizado: marcaPerfil });
    await db.ajustes.delete(viejo);
    for (const t of [db.sesiones, db.bloques, db.rutinas, db.carpetas, db.ejerciciosUsuario, db.actividades, db.trazados] as const) {
      await (t as typeof db.sesiones).where("perfilId").equals(viejo).modify({ perfilId: nuevo, actualizado: ahora });
    }
    await db.grabaciones.where("perfilId").equals(viejo).modify({ perfilId: nuevo });
    for (const pr of await db.prefs.where("perfilId").equals(viejo).toArray()) {
      await db.prefs.delete(pr.clave);
      await db.prefs.put({ ...pr, clave: `${nuevo}|${pr.ejercicioId}`, perfilId: nuevo, actualizado: ahora });
    }
    if ((await db.meta.get("perfilActivo"))?.valor === viejo) await db.meta.put({ clave: "perfilActivo", valor: nuevo });
  });
  await db.meta.delete("sync.subidoHasta");
}

/**
 * Al abrir la app: si la cuenta ya está unida a un perfil, ese es el perfil del móvil (se adopta o se le
 * pasan los datos locales). Devuelve el perfil activo. Sin servidor o sin conexión, el local de siempre.
 */
export async function prepararCuenta(perfilActivo: string, esperaMs = 3000): Promise<string> {
  try {
    const cuenta = await Promise.race([
      api<Cuenta>("/yo"),
      new Promise<never>((_, no) => setTimeout(() => no(new SinServidor()), esperaMs)),
    ]);
    fijar({ email: cuenta.email, propia: cuenta.propia, conexion: "conectado" });
    await ponerMeta("cuenta", cuenta.email);
    if (!cuenta.perfil) return perfilActivo;
    const { perfilId, nombre } = cuenta.perfil;
    // Ya estaba en este móvil: se respeta quién está usando la app («Cambiar de persona»).
    if (await db.perfiles.get(perfilId)) { await ponerMeta("perfilDelMovil", perfilId); return perfilActivo; }
    // Primera vez con esta cuenta en el móvil: el perfil local (con sus datos, si los hay) pasa a ser el de la cuenta.
    await reasignarPerfil((await perfilDelMovil()) ?? perfilActivo, perfilId, { ganaServidor: true });
    await db.transaction("rw", db.perfiles, db.ajustes, db.meta, async () => {
      const p = await db.perfiles.get(perfilId);
      if (!p) await db.perfiles.put({ id: perfilId, nombre, creado: Date.now(), actualizado: 0 });
      else if (p.actualizado === 0 || p.nombre === "Yo") await db.perfiles.update(perfilId, { nombre });
      if (!(await db.ajustes.get(perfilId))) await db.ajustes.put({ ...ajustesPorDefecto(perfilId), actualizado: 0 });
      await db.meta.bulkPut([{ clave: "perfilActivo", valor: perfilId }, { clave: "nombreElegido", valor: true }, { clave: "perfilDelMovil", valor: perfilId }]);
    });
    return perfilId;
  } catch (e) {
    fijar({ conexion: e instanceof SesionCaducada ? "sesion" : e instanceof SinServidor && !navigator.onLine ? "sin_conexion" : "local" });
    return perfilActivo;
  }
}

// ------------------------------------------------------------------------------ subir y bajar

/** Registros del perfil cambiados desde la última subida. Los de otras personas del móvil no se suben. */
async function cambiosLocales(perfilId: string, desde: number): Promise<RegistroSync[]> {
  const propias = new Set((await db.sesiones.where("perfilId").equals(perfilId).toArray()).map((s) => s.id));
  const out: RegistroSync[] = [];
  for (const tabla of TABLAS_SYNC) {
    const clave = CLAVE_SYNC[tabla];
    const t = db.table(tabla);
    // Con índice en `actualizado` (cardio) solo se leen los cambiados: los trazados pesan.
    const filas = (await (t.schema.idxByName.actualizado ? t.where("actualizado").above(desde) : t).toArray()) as Record<string, unknown>[];
    for (const d of filas) {
      const actualizado = Number(d.actualizado ?? 0);
      if (actualizado <= desde) continue;
      const suya = tabla === "perfiles" ? d.id === perfilId : tabla === "series" ? propias.has(d.sesionId as string) : d.perfilId === perfilId;
      if (!suya) continue;
      // Los ejercicios propios viajan sin la foto o el vídeo (se quedan en este móvil).
      out.push({ tabla, id: String(d[clave]), actualizado, datos: d });
    }
  }
  return out;
}

async function subir(perfilId: string) {
  const inicio = Date.now();
  const desde = (await meta<number>("sync.subidoHasta")) ?? 0;
  const cambios = await cambiosLocales(perfilId, desde);
  for (const lote of partirEnLotes(cambios)) await api("/sync/subir", { registros: lote });
  await ponerMeta("sync.subidoHasta", inicio - 1);
}

/** Aplica lo descargado con la misma regla que el servidor: gana el `actualizado` mayor. */
async function aplicar(registros: RegistroSync[]) {
  const porTabla = new Map<TablaSync, RegistroSync[]>();
  for (const r of registros) porTabla.set(r.tabla, [...(porTabla.get(r.tabla) ?? []), r]);
  await db.transaction("rw", [...porTabla.keys()].map((t) => db.table(t)), async () => {
    for (const [tabla, rs] of porTabla) {
      const t = db.table(tabla);
      for (const r of rs) {
        const previo = (await t.get(r.id)) as { actualizado?: number } | undefined;
        if (!previo || (previo.actualizado ?? 0) < r.actualizado) await t.put(r.datos);
      }
    }
  });
}

async function bajar() {
  let desde = (await meta<number>("sync.bajadoHasta")) ?? 0;
  for (;;) {
    const r = await api<RespuestaBajada>(`/sync/bajar?desde=${desde}`);
    if (r.registros.length) await aplicar(r.registros);
    desde = r.hasta;
    await ponerMeta("sync.bajadoHasta", desde);
    if (!r.mas) break;
  }
}

// ------------------------------------------------------------------------------ Modo Pareja

/**
 * Entrega a cada pareja con cuenta su parte de los entrenos en pareja terminados en este móvil. El id de
 * la entrega es el de su sesión, así que reintentar no la duplica.
 */
async function entregar(perfilId: string, personas: Persona[]) {
  const conCuenta = new Set(personas.map((p) => p.perfilId));
  const hechas = new Set((await meta<string[]>("sync.entregadas")) ?? []);
  const suyas = porEntregar(await db.sesiones.toArray(), perfilId, conCuenta, hechas);
  for (const s of suyas) {
    const bloques = (await db.bloques.where("sesionId").equals(s.id).toArray()).filter((b) => !b.borrado);
    const series = (await db.series.where("sesionId").equals(s.id).toArray()).filter((x) => !x.borrado);
    const propios = await db.ejerciciosUsuario.bulkGet([...new Set(bloques.map((b) => b.ejercicioId).filter((id) => id.startsWith("u-")))]);
    const registros: RegistroSync[] = [
      { tabla: "sesiones", id: s.id, actualizado: s.actualizado, datos: { ...s } },
      ...bloques.map((b) => ({ tabla: "bloques" as const, id: b.id, actualizado: b.actualizado, datos: { ...b } })),
      ...series.map((x) => ({ tabla: "series" as const, id: x.id, actualizado: x.actualizado, datos: { ...x } })),
      // Sus ejercicios propios van con él, a nombre de la pareja y sin foto ni vídeo.
      ...propios.flatMap((e) => (e ? [{ tabla: "ejerciciosUsuario" as const, id: e.id, actualizado: e.actualizado, datos: { ...e, perfilId: s.perfilId, mediaId: null } }] : [])),
    ];
    await api("/entregas", { id: s.id, para: s.perfilId, registros });
    hechas.add(s.id);
    await ponerMeta("sync.entregadas", [...hechas]);
  }
}

export async function aceptarEntrega(id: string) {
  await api(`/entregas/${encodeURIComponent(id)}/aceptar`, {});
  fijar({ entregas: estado.entregas.filter((e) => e.id !== id) });
  void sincronizar();
}
export async function rechazarEntrega(id: string) {
  await api(`/entregas/${encodeURIComponent(id)}/rechazar`, {});
  fijar({ entregas: estado.entregas.filter((e) => e.id !== id) });
}

const VALE_COMPARTIDO = 10 * 60_000;

/**
 * Trae el peso, el sexo y las series de la otra persona, para su liga y sus récords. El servidor solo los da si ya
 * hay algún entreno en pareja aceptado entre las dos; si no (o si deja de haberlo), aquí no se guarda nada.
 */
async function traerCompartido(perfilId: string) {
  const clave = claveCompartido(perfilId);
  if (Date.now() - ((await meta<CompartidoGuardado>(clave))?.traido ?? 0) < VALE_COMPARTIDO) return;
  const datos = await api<HistorialCompartido | null>(`/pareja/${encodeURIComponent(perfilId)}`);
  if (datos) await ponerMeta(clave, { traido: Date.now(), datos } satisfies CompartidoGuardado);
  else await db.meta.delete(clave);
}

/** En un entreno en pareja en curso, lo de la otra persona al día: pudo empezarse sin conexión. */
async function traerDeLaPareja(perfilId: string, personas: Persona[]) {
  await db.meta.delete(claveCompartido(perfilId)); // lo propio llega entero por la sincronización
  const activas = (await db.sesiones.toArray()).filter((s) => s.estado === "activa" && !s.borrado && s.parejaId);
  for (const s of activas) if (s.perfilId !== perfilId && personas.some((p) => p.perfilId === s.perfilId)) await traerCompartido(s.perfilId);
}

/**
 * Elegir como pareja a alguien del directorio: su perfil local lleva el id de su cuenta. Si ya estaba en
 * el móvil creado por nombre, se le pasa ese id para que sus entrenos anteriores también le lleguen.
 */
export async function perfilDePersona(p: Persona, normalizar: (n: string) => string): Promise<string> {
  const id = await perfilLocalDe(p, normalizar);
  // Se espera un poco, porque sus series salen de su última vez. Si tarda o no hay conexión, llegará con el entreno empezado.
  await Promise.race([traerCompartido(id).catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
  return id;
}

async function perfilLocalDe(p: Persona, normalizar: (n: string) => string): Promise<string> {
  if (await db.perfiles.get(p.perfilId)) return p.perfilId;
  const activo = (await db.meta.get("perfilActivo"))?.valor;
  const porNombre = (await db.perfiles.toArray()).find((x) => x.id !== activo && normalizar(x.nombre) === normalizar(p.nombre)
    && !estado.personas.some((q) => q.perfilId === x.id));
  if (porNombre) await reasignarPerfil(porNombre.id, p.perfilId);
  else {
    await db.perfiles.put({ id: p.perfilId, nombre: p.nombre, creado: Date.now(), actualizado: 0 });
    await db.ajustes.put({ ...ajustesPorDefecto(p.perfilId), actualizado: 0 });
  }
  return p.perfilId;
}

// ------------------------------------------------------------------------------ ciclo

let enCurso: Promise<void> | null = null;
let perfilActual: () => string | null = () => null;

/**
 * Una pasada completa: unir la cuenta si hace falta, subir, bajar, entregar y leer pendientes. Se sincroniza
 * el perfil de la cuenta (el dueño del móvil), aunque en pantalla esté otra persona («Cambiar de persona»).
 */
export function sincronizar(): Promise<void> {
  enCurso ??= (async () => {
    const activo = perfilActual();
    if (!activo) return;
    try {
      const cuenta = await api<Cuenta>("/yo");
      fijar({ email: cuenta.email, propia: cuenta.propia });
      let perfilId = cuenta.perfil?.perfilId;
      if (!perfilId) {
        // La primera vez, el perfil del dueño del móvil pasa a ser el de la cuenta (cuando ya tiene nombre).
        const propio = (await perfilDelMovil()) ?? activo;
        const p = await db.perfiles.get(propio);
        if (!p || (p.nombre === "Yo" && !(await meta("nombreElegido")))) { fijar({ conexion: "conectado" }); return; }
        perfilId = (await api<Persona>("/yo", { perfilId: propio, nombre: p.nombre })).perfilId;
        await ponerMeta("perfilDelMovil", perfilId);
      }
      // Sus datos aún no están en el móvil (se adoptan al abrir la app): de momento solo se baja.
      if (await db.perfiles.get(perfilId)) await subir(perfilId);
      await bajar();
      const personas = await api<Persona[]>("/personas");
      await entregar(perfilId, personas);
      await traerDeLaPareja(perfilId, personas).catch((e) => console.warn("Pareja:", e)); // sin esto se entrena igual
      const entregas = await api<EntregaPendiente[]>("/entregas");
      fijar({ conexion: "conectado", ultima: Date.now(), personas, entregas, perfilCuenta: perfilId });
    } catch (e) {
      fijar({ conexion: e instanceof SesionCaducada ? "sesion" : e instanceof SinServidor ? (navigator.onLine ? "local" : "sin_conexion") : "sin_conexion" });
      if (!(e instanceof SinServidor) && !(e instanceof SesionCaducada)) console.warn("Sincronización:", e);
    }
  })().finally(() => { enCurso = null; });
  return enCurso;
}

/** ¿Ha llegado al servidor la última pasada? */
export const estaConectado = () => estado.conexion === "conectado";

/** Arranca la sincronización periódica (cada minuto con la app visible, al volver y al recuperar conexión). */
export function iniciarSincronizacion(perfil: () => string | null) {
  perfilActual = perfil;
  void sincronizar();
  const t = setInterval(() => { if (document.visibilityState === "visible") void sincronizar(); }, 60_000);
  const alVolver = () => { if (document.visibilityState === "visible") void sincronizar(); };
  document.addEventListener("visibilitychange", alVolver);
  window.addEventListener("online", alVolver);
  return () => { clearInterval(t); document.removeEventListener("visibilitychange", alVolver); window.removeEventListener("online", alVolver); };
}
