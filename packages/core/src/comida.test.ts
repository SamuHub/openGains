import { describe, expect, it } from "vitest";
import { desfaseDia, fraccionAnillo, segmentosAnillo, semanaDe, sumarDias } from "./comida";

describe("semana", () => {
  it("va de lunes a domingo", () => {
    expect(semanaDe("2026-12-11")).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(semanaDe("2026-12-07")[0]).toBe("2026-12-07");
    expect(semanaDe("2026-12-13")[0]).toBe("2026-12-07");
  });

  it("cruza meses, años y cambios de hora", () => {
    expect(semanaDe("2027-01-01")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(semanaDe("2026-03-29")).toEqual(["2026-03-23", "2026-03-24", "2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29"]);
    expect(semanaDe("2026-10-25")[6]).toBe("2026-10-25");
  });

  it("suma y resta días", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("desfase del día", () => {
  it("es el de la medianoche local de ese día", () => {
    // La zona del proceso de pruebas puede ser cualquiera: se compara con Date directamente.
    expect(desfaseDia("2026-12-11")).toBe(new Date(2026, 11, 11).getTimezoneOffset());
    expect(desfaseDia("2026-07-01")).toBe(new Date(2026, 6, 1).getTimezoneOffset());
  });
});

describe("anillos", () => {
  it("la fracción se limita a una vuelta y sin objetivo no hay arco", () => {
    expect(fraccionAnillo(1050, 2100)).toBe(0.5);
    expect(fraccionAnillo(3000, 2100)).toBe(1);
    expect(fraccionAnillo(500, null)).toBe(0);
    expect(fraccionAnillo(500, 0)).toBe(0);
    expect(fraccionAnillo(0, 2100)).toBe(0);
  });

  it("reparte lo consumido por comida, con hueco entre segmentos", () => {
    const s = segmentosAnillo([300, 600, 150], 2100, 0.01);
    expect(s).toHaveLength(3);
    expect(s[0]!.inicio).toBe(0);
    expect(s[0]!.fin).toBeCloseTo(300 / 2100 - 0.01);
    expect(s[1]!.inicio).toBeCloseTo(300 / 2100);
    expect(s[2]!.fin).toBeCloseTo(1050 / 2100 - 0.01);
  });

  it("un solo segmento no lleva hueco", () => {
    expect(segmentosAnillo([700], 2100)).toEqual([{ inicio: 0, fin: 700 / 2100 }]);
  });

  it("pasado el objetivo cierra la vuelta en proporción", () => {
    const s = segmentosAnillo([2000, 2000], 2000, 0);
    expect(s[0]).toEqual({ inicio: 0, fin: 0.5 });
    expect(s[1]).toEqual({ inicio: 0.5, fin: 1 });
  });

  it("las comidas sin aporte no ocupan arco y un segmento corto conserva su largo", () => {
    const s = segmentosAnillo([0, 10, 1000], 2000, 0.012);
    expect(s).toHaveLength(2);
    expect(s[0]!.fin).toBeCloseTo(10 / 2000);
    expect(segmentosAnillo([0, 0], 2000)).toEqual([]);
    expect(segmentosAnillo([100], null)).toEqual([]);
  });
});
