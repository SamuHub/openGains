import { describe, expect, it } from "vitest";
import { semanasCardio } from "./historial";
import type { Actividad } from "./tipos";

const act = (dia: string, km: number, min: number, deporte: Actividad["deporte"] = "carrera") =>
  ({ inicio: new Date(`${dia}T10:00:00`).getTime(), distancia: km * 1000, enMovimiento: min * 60, deporte }) as Actividad;

describe("semanas de cardio", () => {
  it("agrupa por semanas de lunes a domingo y calcula el ritmo solo con las carreras", () => {
    const s = semanasCardio([
      act("2026-12-07", 5, 30), act("2026-12-13", 5, 25), act("2026-12-12", 4, 60, "caminata"),
      act("2026-11-30", 10, 55), act("2026-01-01", 3, 20),
    ], "2026-12-12", 3);
    expect(s.map((x) => x.lunes)).toEqual(["2026-11-23", "2026-11-30", "2026-12-07"]);
    expect(s[0]).toEqual({ lunes: "2026-11-23", distancia: 0, enMovimiento: 0, ritmoCarrera: null });
    expect(s[1]!.distancia).toBe(10_000);
    expect(s[2]!.distancia).toBe(14_000);
    expect(s[2]!.ritmoCarrera).toBe(330); // 55 min en 10 km de carrera: 5:30 /km
  });
});
