import { describe, expect, it } from "vitest";
import { esDelPerfil, partirEnLotes, type RegistroSync, registroValido, TABLAS_SYNC } from "../sync";
import { codificarTrazado } from "./trazado";
import type { Actividad, Trazado } from "./tipos";
import { TAM_MAX_TRAZADO } from "./validar";

const actividad = (p: Partial<Actividad> = {}): Actividad => ({
  id: "a1", perfilId: "p1", deporte: "carrera", inicio: 1000, fin: 1_801_000, duracion: 1800, enMovimiento: 1750, distancia: 5000,
  desnivel: 20, kcal: 350, fuente: "gps", nota: "", sensacion: null, parciales: [], mejoresMarcas: [], actualizado: 5, ...p,
});
const trazado = (p: Partial<Trazado> = {}): Trazado => ({
  id: "a1", perfilId: "p1", actualizado: 5,
  puntos: codificarTrazado([{ t: 1000, lat: 40.4, lon: -3.7, ele: 650 }, { t: 2000, lat: 40.40003, lon: -3.7, ele: 650 }]), ...p,
});
const reg = <T extends { id: string; actualizado: number }>(tabla: RegistroSync["tabla"], datos: T): RegistroSync =>
  ({ tabla, id: datos.id, actualizado: datos.actualizado, datos: datos as unknown as Record<string, unknown> });

describe("sincronización del cardio", () => {
  it("las actividades y sus trazados viajan, y son de quien los graba", () => {
    expect(TABLAS_SYNC).toContain("actividades");
    expect(TABLAS_SYNC).toContain("trazados");
    expect(registroValido(reg("actividades", actividad()))).toBe(true);
    expect(registroValido(reg("trazados", trazado()))).toBe(true);
    expect(esDelPerfil(reg("trazados", trazado()), "p1")).toBe(true);
    expect(esDelPerfil(reg("actividades", actividad()), "p2")).toBe(false);
  });

  it("rechaza actividades y trazados mal formados o demasiado grandes", () => {
    expect(registroValido(reg("actividades", actividad({ deporte: "petanca" as never })))).toBe(false);
    expect(registroValido(reg("actividades", actividad({ fin: 0 })))).toBe(false);
    expect(registroValido(reg("actividades", actividad({ sensacion: 6 })))).toBe(false);
    expect(registroValido(reg("actividades", actividad({ nota: "x".repeat(70_000) })))).toBe(false);
    const t = trazado();
    expect(registroValido(reg("trazados", { ...t, puntos: { ...t.puntos, v: 2 as never } }))).toBe(false);
    expect(registroValido(reg("trazados", { ...t, puntos: { ...t.puntos, huecos: [[1, "x" as never]] } }))).toBe(false);
    expect(registroValido(reg("trazados", { ...t, puntos: { ...t.puntos, lat: "?".repeat(TAM_MAX_TRAZADO) } }))).toBe(false);
    expect(registroValido(reg("trazados", { ...t, borrado: 1, puntos: { ...t.puntos, lat: "?".repeat(TAM_MAX_TRAZADO) } }))).toBe(false);
  });

  it("parte la subida por número de registros y por tamaño, sin dejar nunca un lote vacío", () => {
    const peq = Array.from({ length: 7 }, (_, i) => ({ i }));
    expect(partirEnLotes(peq, 3).map((l) => l.length)).toEqual([3, 3, 1]);
    const grandes = [{ x: "a".repeat(600) }, { x: "b".repeat(600) }, { x: "c".repeat(100) }, { x: "d".repeat(2000) }];
    expect(partirEnLotes(grandes, 500, 1000).map((l) => l.length)).toEqual([1, 2, 1]);
    expect(partirEnLotes([], 3)).toEqual([]);
  });
});
