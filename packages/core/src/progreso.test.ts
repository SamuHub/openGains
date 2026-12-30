import { describe, expect, it } from "vitest";
import { estadoDia, finDeMes, mediasSemanales, otroMes, repartoEnergia, semanasDelMes, serieDiaria } from "./progreso";

describe("progreso", () => {
  it("distingue sin datos, sin objetivo, dentro y fuera", () => {
    expect(estadoDia(null, 2000, 0.1)).toBe("sin-datos");
    expect(estadoDia(1800, null, 0.1)).toBe("sin-objetivo");
    expect(estadoDia(1800, 2000, 0.1)).toBe("dentro");
    expect(estadoDia(2201, 2000, 0.1)).toBe("fuera");
    expect(estadoDia(0, 2000, 0.1)).toBe("fuera");
  });

  it("parte el mes en semanas de lunes a domingo", () => {
    const s = semanasDelMes("2026-12-11"); // el 1 de diciembre de 2026 es martes
    expect(s).toHaveLength(5);
    expect(s[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(s[4]).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
    expect(semanasDelMes("2026-02-15")).toHaveLength(5); // empieza en domingo: su primera fila solo tiene el 1
  });

  it("cambia de mes y sabe dónde acaba", () => {
    expect(otroMes("2026-01-31", -1)).toBe("2025-12-01");
    expect(otroMes("2026-12-11", 1)).toBe("2027-01-01");
    expect(finDeMes("2028-02-10")).toEqual({ fin: "2028-02-29", dias: 29 });
  });

  it("rellena los días sin datos con null", () => {
    const s = serieDiaria("2026-12-11", 3, [{ day: "2026-12-10", kcal: 1 }]);
    expect(s).toEqual([{ dia: "2026-12-09", dato: null }, { dia: "2026-12-10", dato: { day: "2026-12-10", kcal: 1 } }, { dia: "2026-12-11", dato: null }]);
  });

  it("reparte la energía en enteros que suman 100", () => {
    expect(repartoEnergia(100, 200, 50)).toEqual({ proteina: 24, hidratos: 49, grasa: 27 });
    const r = repartoEnergia(33, 33, 14.7)!;
    expect(r.proteina + r.hidratos + r.grasa).toBe(100);
    expect(repartoEnergia(0, 0, 0)).toBeNull();
  });

  it("hace medias semanales solo con los días registrados", () => {
    const m = mediasSemanales([
      { dia: "2026-11-30", valor: 2000, objetivo: 2100 }, // lunes
      { dia: "2026-12-01", valor: null, objetivo: null },
      { dia: "2026-12-02", valor: 1600, objetivo: 2100 },
      { dia: "2026-12-07", valor: null, objetivo: null }, // otra semana, sin registros
    ]);
    expect(m).toEqual([{ dia: "2026-11-30", valor: 1800, objetivo: 2100 }, { dia: "2026-12-07", valor: null, objetivo: null }]);
  });
});
