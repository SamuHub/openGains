import type { Serie } from "@opengains/core";
import { db, TABLAS } from "./db";

export const FORMATO = "opengains-export";

export async function exportarTodo() {
  const datos: Record<string, unknown[]> = {};
  for (const t of TABLAS) datos[t] = await db.table(t).toArray();
  // Con varias personas en el móvil (Modo Pareja), la copia dice de quién es.
  const perfilActivo = (await db.meta.get("perfilActivo"))?.valor as string | undefined;
  return { formato: FORMATO, version: 1, exportado: new Date().toISOString(), perfilActivo, datos };
}

/**
 * Importa un JSON exportado. Fusiona por id: si un registro ya existe, gana el más reciente
 * (`actualizado`), igual que la sincronización.
 */
export async function importarTodo(json: unknown, perfilActivo?: string): Promise<{ nuevos: number; actualizados: number; cambiaPerfil: boolean }> {
  const j = json as { formato?: string; datos?: Record<string, unknown[]>; perfilActivo?: string };
  if (j?.formato !== FORMATO || !j.datos) throw new Error("El archivo no es una exportación de OpenGains.");
  let nuevos = 0, actualizados = 0;
  await db.transaction("rw", TABLAS.map((t) => db.table(t)), async () => {
    for (const t of TABLAS) {
      const tabla = db.table(t);
      const clave = tabla.schema.primKey.keyPath as string;
      for (const r of (j.datos![t] ?? []) as Record<string, unknown>[]) {
        const previo = await tabla.get(r[clave] as string);
        if (!previo) { await tabla.put(r); nuevos++; }
        else if (((r.actualizado as number) ?? 0) > ((previo.actualizado as number) ?? 0)) { await tabla.put(r); actualizados++; }
      }
    }
  });
  // Copia de otro móvil: si el perfil activo está vacío, se adopta el perfil importado con entrenos.
  let cambiaPerfil = false;
  if (perfilActivo && !(await db.sesiones.where("perfilId").equals(perfilActivo).count())) {
    const sesiones = (j.datos.sesiones ?? []) as { perfilId: string }[];
    // Copias nuevas: el perfil activo de la copia. Antiguas (una sola persona): el de sus entrenos.
    const otro = j.perfilActivo && j.perfilActivo !== perfilActivo ? j.perfilActivo : sesiones.find((s) => s.perfilId !== perfilActivo)?.perfilId;
    if (otro && (await db.perfiles.get(otro))) {
      await db.meta.put({ clave: "perfilActivo", valor: otro });
      cambiaPerfil = true;
    }
  }
  // Lo importado puede ser más antiguo que la última subida: se vuelve a subir todo.
  await db.meta.delete("sync.subidoHasta");
  return { nuevos, actualizados, cambiaPerfil };
}

/** CSV de series hechas: una fila por serie, apto para hojas de cálculo (separador «;»). */
export async function exportarCSV(nombreDe: (id: string) => string): Promise<string> {
  const sesiones = new Map((await db.sesiones.toArray()).filter((s) => !s.borrado && s.estado === "terminada").map((s) => [s.id, s]));
  const bloques = new Map((await db.bloques.toArray()).filter((b) => !b.borrado).map((b) => [b.id, b]));
  const filas: string[] = ["fecha;entreno;ejercicio;serie;tipo;kg;reps;segundos;metros;nota"];
  const series = (await db.series.toArray()).filter((s: Serie) => !s.borrado && s.hecha === 1);
  const q = (x: unknown) => {
    const s = x == null ? "" : String(x);
    return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const num = (x: number | null) => (x == null ? "" : String(x).replace(".", ","));
  series.sort((a, b) => (a.sesionId === b.sesionId ? (bloques.get(a.bloqueId)?.orden ?? 0) - (bloques.get(b.bloqueId)?.orden ?? 0) || a.orden - b.orden : a.sesionId < b.sesionId ? -1 : 1));
  for (const s of series) {
    const ses = sesiones.get(s.sesionId), b = bloques.get(s.bloqueId);
    if (!ses || !b) continue;
    filas.push([new Date(ses.inicio).toISOString().slice(0, 16).replace("T", " "), q(ses.nombre), q(nombreDe(b.ejercicioId)),
      s.orden + 1, s.tipo, num(s.kg), num(s.reps), num(s.segundos), num(s.metros), q(s.nota)].join(";"));
  }
  return "﻿" + filas.join("\n");
}

export function descargar(nombre: string, contenido: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
