import { describe, expect, it } from "vitest";
import { cambiosRutina, fusionarRutina } from "./rutinas";
import type { RutinaEjercicio } from "./tipos";

const ej = (ejercicioId: string, series = 3): RutinaEjercicio =>
  ({ ejercicioId, series, repsMin: 8, repsMax: 12, kg: null, segundos: null, descanso: null });

describe("cambiosRutina", () => {
  it("sin cambios aunque cambie el orden", () => {
    expect(cambiosRutina(["a", "b", "c"], ["c", "a", "b"])).toEqual({ anadidos: [], quitados: [] });
  });
  it("añadidos y quitados", () => {
    expect(cambiosRutina(["a", "b", "c"], ["a", "c", "d"])).toEqual({ anadidos: ["d"], quitados: ["b"] });
  });
  it("cuenta las repeticiones del mismo ejercicio", () => {
    expect(cambiosRutina(["a", "a", "b"], ["a", "b"])).toEqual({ anadidos: [], quitados: ["a"] });
    expect(cambiosRutina(["a"], ["a", "a"])).toEqual({ anadidos: ["a"], quitados: [] });
  });
  it("rutina vacía o entreno vacío", () => {
    expect(cambiosRutina([], ["a"])).toEqual({ anadidos: ["a"], quitados: [] });
    expect(cambiosRutina(["a"], [])).toEqual({ anadidos: [], quitados: ["a"] });
  });
});

describe("fusionarRutina", () => {
  it("conserva la configuración de la rutina, añade los nuevos y sigue el orden del entreno", () => {
    const rutina = [ej("a", 5), ej("b", 4), ej("c", 2)];
    const sesion = [ej("c", 1), ej("d", 3), ej("a", 1)];
    expect(fusionarRutina(rutina, sesion)).toEqual([ej("c", 2), ej("d", 3), ej("a", 5)]);
  });
  it("un ejercicio repetido usa cada configuración una vez", () => {
    expect(fusionarRutina([ej("a", 5), ej("a", 2)], [ej("a", 1), ej("a", 1), ej("a", 9)])).toEqual([ej("a", 5), ej("a", 2), ej("a", 9)]);
  });
});
