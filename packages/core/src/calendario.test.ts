import { describe, expect, it } from "vitest";
import { agruparPorDia, comidaPorDia } from "./calendario";

describe("calendario general", () => {
  it("agrupa por fecha local y conserva el orden de los registros de un día", () => {
    const noche = { id: "noche", inicio: new Date(2026, 11, 31, 23, 59).getTime() };
    const mediodia = { id: "mediodia", inicio: new Date(2026, 11, 31, 12).getTime() };
    const madrugada = { id: "madrugada", inicio: new Date(2027, 0, 1, 0, 1).getTime() };
    expect(agruparPorDia([madrugada, noche, mediodia])).toEqual(new Map([
      ["2027-01-01", [madrugada]],
      ["2026-12-31", [noche, mediodia]],
    ]));
    expect(agruparPorDia([]).size).toBe(0);
  });

  it("conserva el estado del objetivo, incluidos cero kcal y los días sin registro", () => {
    const dias = comidaPorDia([
      { day: "2026-12-01", calories: "2200", calorie_goal: "2000" },
      { day: "2026-12-02", calories: "2201", calorie_goal: "2000" },
      { day: "2026-12-03", calories: 0 },
    ], 0.1);
    expect(dias.get("2026-12-01")).toEqual({ kcal: 2200, estado: "dentro" });
    expect(dias.get("2026-12-02")).toEqual({ kcal: 2201, estado: "fuera" });
    expect(dias.get("2026-12-03")).toEqual({ kcal: 0, estado: "sin-objetivo" });
    expect(dias.has("2026-12-04")).toBe(false);
  });
});
