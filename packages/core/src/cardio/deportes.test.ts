import { describe, expect, it } from "vitest";
import { registroValido } from "../sync";
import {
  crearActividadManual, DEPORTES_ELEGIBLES, DEPORTES_MANUALES, editarActividadManual, gastoActividad, nombreActividad, gastoDeporte, musculosDeDeportes, nombreDeporte, type DeporteManual,
} from "./deportes";
import { deportesHechos, pestanaDeActividad, recordsCardio, semanaDeportes, semanasCardio } from "./historial";

const partido = (p: Partial<Parameters<typeof crearActividadManual>[0]> = {}) => crearActividadManual({
  perfilId: "p1", deporte: "futbol", intensidad: 2, inicio: Date.parse("2026-12-08T19:00:00"), minutos: 40, ...p,
}, "a1", 80, 5);

describe("otra actividad y editar", () => {
  it("«Otra» guarda el nombre en la nota y las kcal escritas, sin músculos", () => {
    const a = partido({ deporte: "otro", nota: " Remo en el Retiro ", kcal: 312.4 });
    expect(a.kcal).toBe(312);
    expect(nombreActividad(a)).toBe("Remo en el Retiro");
    expect(gastoActividad(a, 80)).toBe(312);
    expect(musculosDeDeportes([a])).toEqual({});
    expect(registroValido({ tabla: "actividades", id: a.id, actualizado: 5, datos: a })).toBe(true);
    expect(nombreActividad(partido())).toBe("Fútbol");
  });
  it("el voleibol ya no se ofrece, pero sigue existiendo para las que ya hay", () => {
    expect(DEPORTES_ELEGIBLES).not.toContain("voleibol");
    expect(DEPORTES_ELEGIBLES.at(-1)).toBe("otro");
    expect(nombreDeporte("voleibol")).toBe("Voleibol");
  });
  it("cambiar el día conserva la hora y, si quedaría en el futuro, termina ahora", () => {
    const a = partido(); // 8 de diciembre a las 19:00, 40 min
    const ahora = Date.parse("2026-12-10T12:00:00");
    const c = editarActividadManual(a, { dia: "2026-12-05", minutos: 40, intensidad: 2 }, 80, ahora);
    expect(c.inicio).toBe(Date.parse("2026-12-05T19:00:00"));
    expect(c.fin).toBe(Date.parse("2026-12-05T19:40:00"));
    expect(c.kcal).toBe(a.kcal); // sin cambios de minutos ni intensidad, mismas kcal
    const hoy = editarActividadManual(a, { dia: "2026-12-10", minutos: 40, intensidad: 2 }, 80, ahora);
    expect(hoy.fin).toBe(ahora);
  });
  it("recalcula las kcal al cambiar minutos o intensidad; en «Otra», las escritas y el nombre", () => {
    const ahora = Date.parse("2026-12-10T12:00:00");
    const c = editarActividadManual(partido(), { dia: "2026-12-08", minutos: 60, intensidad: 3 }, 80, ahora);
    expect(c.kcal).toBe(Math.round(gastoDeporte("futbol", 3, 60, 80)));
    expect(c.duracion).toBe(3600);
    const otra = partido({ deporte: "otro", nota: "Remo", kcal: 300 });
    const o = editarActividadManual(otra, { dia: "2026-12-08", minutos: 40, intensidad: 2, nota: "Kayak ", kcal: 250 }, 80, ahora);
    expect(o).toMatchObject({ kcal: 250, nota: "Kayak" });
    expect(editarActividadManual({ ...otra, deporte: "carrera", fuente: "gps" }, { dia: "2026-12-08", minutos: 40, intensidad: 2 }, 80, ahora)).toEqual({});
  });
});

describe("deportes a mano", () => {
  it("el gasto es (MET − 1) × kg × horas según la intensidad", () => {
    expect(gastoDeporte("futbol", 2, 40, 80)).toBeCloseTo((7 - 1) * 80 * (40 / 60));
    expect(gastoDeporte("bloque", 3, 60, 70)).toBeCloseTo(6.5 * 70);
    expect(gastoDeporte("caminar", 2, 60, 70)).toBeCloseTo(2.5 * 70);
    expect(gastoDeporte("futbol", 2, 0, 80)).toBe(0);
    expect(gastoDeporte("futbol", 2, 40, 0)).toBe(0);
  });

  it("crea una actividad válida para la sincronización, sin distancia ni marcas", () => {
    const a = partido();
    expect(a).toMatchObject({ fuente: "manual", distancia: 0, duracion: 2400, enMovimiento: 2400, kcal: 320, intensidad: 2 });
    expect(a.fin - a.inicio).toBe(2_400_000);
    expect(registroValido({ tabla: "actividades", id: a.id, actualizado: a.actualizado, datos: { ...a } })).toBe(true);
    expect(registroValido({ tabla: "actividades", id: a.id, actualizado: 5, datos: { ...a, fuente: "gps" } })).toBe(false);
    expect(registroValido({ tabla: "actividades", id: a.id, actualizado: 5, datos: { ...a, intensidad: 4 } })).toBe(false);
    expect(nombreDeporte("bloque")).toBe("Escalada");
    expect(nombreDeporte("caminar")).toBe(nombreDeporte("caminata"));
  });

  it("sin peso no guarda kcal y se estiman al leer con el peso del momento", () => {
    const a = crearActividadManual({ perfilId: "p1", deporte: "futbol", intensidad: 3, inicio: 0, minutos: 60 }, "a2", null, 5);
    expect(a.kcal).toBeNull();
    expect(gastoActividad(a, 70)).toBeCloseTo(9 * 70);
    expect(gastoActividad({ ...a, deporte: "carrera", distancia: 10_000, intensidad: undefined }, 70)).toBe(700);
  });

  it("no cuenta en los km ni en los récords", () => {
    const semanas = semanasCardio([partido()], "2026-12-12", 1);
    expect(semanas[0]).toMatchObject({ distancia: 0, ritmoCarrera: null });
    expect(recordsCardio([partido()]).actuales).toEqual([]);
  });

  it("la escalada carga antebrazo y dorsal; los secundarios no se marcan como principales", () => {
    const m = musculosDeDeportes([
      { deporte: "bloque", inicio: 10 }, { deporte: "futbol", inicio: 20 }, { deporte: "carrera", inicio: 30 }, { deporte: "padel", inicio: 40, borrado: 1 },
    ]);
    expect(m.antebrazo).toEqual({ deportes: ["bloque"], principal: true, ultima: 10 });
    expect(m.abdomen).toEqual({ deportes: ["bloque", "futbol"], principal: false, ultima: 20 });
    expect(m.cuadriceps?.deportes).toEqual(["futbol"]);
    expect(Object.keys(m)).not.toContain("manguito_rotador");
  });

  it("los músculos son de la taxonomía del catálogo", () => {
    // Copia de las claves de apps/web/public/catalogo/taxonomia.json (generado, fuera de git).
    const taxonomia = new Set(("pecho deltoide_anterior deltoide_lateral deltoide_posterior manguito_rotador trapecio espalda_alta dorsal lumbar "
      + "biceps triceps antebrazo abdomen oblicuos serrato gluteo gluteo_medio flexores_cadera aductores cuadriceps isquiotibiales gemelos soleo "
      + "tibial cuello").split(" "));
    for (const d of Object.keys(DEPORTES_MANUALES) as DeporteManual[]) {
      for (const m of [...DEPORTES_MANUALES[d].principales, ...DEPORTES_MANUALES[d].secundarios]) expect(taxonomia.has(m), `${d}: ${m}`).toBe(true);
    }
  });

  it("separa Correr de Deportes y resume la semana y los deportes hechos", () => {
    const en = (dia: string, p: Partial<Parameters<typeof crearActividadManual>[0]> = {}, id = dia + (p.deporte ?? "")) =>
      crearActividadManual({ perfilId: "p1", deporte: "futbol", intensidad: 2, inicio: Date.parse(`${dia}T19:00:00`), minutos: 60, ...p }, id, 80, 5);
    const carrera = { ...en("2026-12-08"), id: "c", deporte: "carrera" as const, fuente: "gps" as const, distancia: 5000, kcal: 300 };
    expect(pestanaDeActividad(carrera)).toBe("correr");
    expect(pestanaDeActividad({ fuente: "archivo" })).toBe("correr");
    expect(pestanaDeActividad(en("2026-12-08"))).toBe("deportes");
    const lista = [
      carrera,
      en("2026-12-07"), en("2026-12-09", { deporte: "bloque", minutos: 90 }), { ...en("2026-12-10"), borrado: 1 as const },
      en("2026-12-06"), // domingo de la semana anterior
      en("2026-11-20", { deporte: "bloque" }), en("2026-11-01", { deporte: "bloque" }), en("2026-09-10", { deporte: "padel" }),
    ];
    // Miércoles 9: fútbol el lunes 7 y escalada el 9 (la carrera y el borrado no cuentan).
    expect(semanaDeportes(lista, "2026-12-09")).toEqual({ sesiones: 2, tiempo: 9000, kcal: 480 + Math.round(4.8 * 80 * 1.5) });
    expect(semanaDeportes(lista, "2026-12-09").kcal).toBe(Math.round(gastoDeporte("futbol", 2, 60, 80)) + Math.round(gastoDeporte("bloque", 2, 90, 80)));
    expect(semanaDeportes([{ ...en("2026-12-08"), kcal: null }], "2026-12-09")).toEqual({ sesiones: 1, tiempo: 3600, kcal: null });
    const hechos = deportesHechos(lista, "2026-12-09");
    expect(hechos.map((h) => h.deporte)).toEqual(["bloque", "futbol"]); // 3 de escalada antes que 2 de fútbol; el pádel, de hace más de 90 días
    expect(hechos[0]).toMatchObject({ sesiones: 3, sesionesMes: 2, tiempoMes: 5400 + 3600, ultima: Date.parse("2026-12-09T19:00:00") });
  });
});
