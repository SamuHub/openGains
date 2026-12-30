import { describe, expect, it } from "vitest";
import { registroValido } from "../sync";
import { crearActividadManual, type DatosDeporte } from "./deportes";
import {
  bloquesPorSesion, bloquesSesion, colorMaximo, colorMaximoDe, detalleValido, limpiarDetalle, mesesDeporte, mesesEscalada, piramideEscalada, resumenFutbol, ultimosMeses,
} from "./detalles";

let n = 0;
const sesion = (d: Partial<DatosDeporte> & { dia?: string } = {}) => crearActividadManual({
  perfilId: "p1", deporte: "bloque", intensidad: 2, inicio: Date.parse(`${d.dia ?? "2026-12-08"}T19:00:00`), minutos: 90, ...d,
}, `a${++n}`, 70, 5);
const valida = (a: ReturnType<typeof sesion>) => registroValido({ tabla: "actividades", id: a.id, actualizado: a.actualizado, datos: { ...a } });

describe("detalles de los deportes", () => {
  it("valida la escalada por colores y el fútbol, y nada en otros deportes", () => {
    expect(detalleValido("bloque", undefined)).toBe(true);
    expect(detalleValido("bloque", { bloques: { verde: 4, azul: 1 } })).toBe(true);
    expect(detalleValido("bloque", { bloques: { rosa: 1 } })).toBe(false);
    expect(detalleValido("bloque", { bloques: { verde: 1.5 } })).toBe(false);
    expect(detalleValido("bloque", { bloques: { verde: -1 } })).toBe(false);
    expect(detalleValido("bloque", { bloques: {}, extra: 1 })).toBe(false);
    expect(detalleValido("futbol", { modo: "partido", formato: "7", resultado: "ganado", goles: 2 })).toBe(true);
    expect(detalleValido("futbol", { modo: "entreno", resultado: "ganado" })).toBe(false);
    expect(detalleValido("futbol", { formato: "5" })).toBe(false);
    expect(detalleValido("futbol", { goles: 51 })).toBe(false);
    expect(detalleValido("padel", {})).toBe(false);
    expect(detalleValido("futbol", { bloques: { verde: 1 } })).toBe(false);
  });

  it("limpia lo que no se guarda y la sincronización lo acepta o lo rechaza", () => {
    expect(limpiarDetalle("bloque", { bloques: { verde: 3, azul: 0 } })).toEqual({ bloques: { verde: 3 } });
    expect(limpiarDetalle("bloque", { bloques: { verde: 0 } })).toBeUndefined();
    expect(limpiarDetalle("futbol", { modo: "entreno", resultado: "ganado", goles: 0 })).toEqual({ modo: "entreno" });
    expect(limpiarDetalle("padel", { goles: 2 })).toBeUndefined();
    const conBloques = sesion({ detalle: { bloques: { amarillo: 2, verde: 0 } } });
    expect(conBloques.detalle).toEqual({ bloques: { amarillo: 2 } });
    expect(valida(conBloques)).toBe(true);
    expect("detalle" in sesion()).toBe(false);
    expect(valida({ ...sesion(), detalle: { bloques: { rosa: 1 } } as never })).toBe(false);
    expect(valida({ ...sesion({ deporte: "padel" }), detalle: { goles: 1 } })).toBe(false);
  });

  it("cuenta bloques, color máximo y la pirámide de la escalada", () => {
    const a = sesion({ detalle: { bloques: { blanco: 5, verde: 4, azul: 1 } } });
    const b = sesion({ detalle: { bloques: { verde: 2, amarillo: 3 } } });
    expect(bloquesSesion(a)).toBe(10);
    expect(colorMaximo(a)).toBe("azul");
    expect(colorMaximo(sesion())).toBeNull();
    expect(colorMaximoDe([b, a, { ...a, deporte: "futbol" }])).toBe("azul");
    expect(colorMaximoDe([b, { ...sesion({ detalle: { bloques: { negro: 1 } } }), borrado: 1 as const }])).toBe("amarillo");
    expect(colorMaximoDe([])).toBeNull();
    const p = piramideEscalada([a, b, { ...b, borrado: 1 as const }, sesion({ deporte: "futbol" })]);
    expect(p.map((x) => x.color)).toEqual(["blanco", "verde", "amarillo", "azul", "morado", "rojo", "negro"]);
    expect(p.map((x) => x.bloques)).toEqual([5, 6, 3, 1, 0, 0, 0]);
  });

  it("agrupa por meses, con los vacíos a cero y el color más difícil de cada mes", () => {
    expect(ultimosMeses("2026-02-15", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    const lista = [
      sesion({ dia: "2026-11-03", detalle: { bloques: { morado: 1, verde: 2 } } }),
      sesion({ dia: "2026-11-20", detalle: { bloques: { azul: 4 } } }),
      sesion({ dia: "2026-12-01" }),
      sesion({ dia: "2026-05-01", detalle: { bloques: { negro: 1 } } }),
    ];
    expect(mesesEscalada(lista, "2026-12-12", 3)).toEqual([
      { mes: "2026-10", sesiones: 0, bloques: 0, maximo: null },
      { mes: "2026-11", sesiones: 2, bloques: 7, maximo: "morado" },
      { mes: "2026-12", sesiones: 1, bloques: 0, maximo: null },
    ]);
    const ultimas = bloquesPorSesion(lista, 2);
    expect(ultimas.map((s) => [s.dia, s.bloques, s.maximo])).toEqual([["2026-11-03", 3, "morado"], ["2026-11-20", 4, "azul"]]); // la de diciembre no tiene bloques
    expect(bloquesPorSesion(lista).map((s) => s.dia)).toEqual(["2026-05-01", "2026-11-03", "2026-11-20"]);
    expect(mesesDeporte(lista, "bloque", "2026-12-12", 2)).toEqual([
      { mes: "2026-11", sesiones: 2, tiempo: 10_800 }, { mes: "2026-12", sesiones: 1, tiempo: 5400 },
    ]);
  });

  it("resume el fútbol: partidos, entrenos, resultados, goles y tiempo", () => {
    const f = (detalle?: DatosDeporte["detalle"]) => sesion({ deporte: "futbol", minutos: 60, detalle });
    const r = resumenFutbol([
      f({ modo: "partido", formato: "7", resultado: "ganado", goles: 2 }),
      f({ modo: "partido", resultado: "perdido" }),
      f({ modo: "entreno", goles: 1 }),
      f(),
      sesion(),
    ]);
    expect(r).toEqual({ sesiones: 4, partidos: 2, entrenos: 1, ganados: 1, empatados: 0, perdidos: 1, goles: 3, tiempo: 14_400 });
  });
});
