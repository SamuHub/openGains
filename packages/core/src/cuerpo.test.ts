import { describe, expect, it } from "vitest";
import { cambioCuerpo, cambioSemanal, composicion, estaCompletada, imc, leerMedidaCuerpo, semanasCuerpo, tendenciaCuerpo } from "./cuerpo";
import { encolarPesada } from "./cola";

describe("composición de la báscula", () => {
  it("calcula los kg de grasa y de masa magra desde el texto de nutrición", () => {
    const c = composicion({
      measured_on: "2026-12-21", weight_kg: "80.000", body_fat_pct: "20.00", body_water_pct: "56.40", muscle_pct: "40.10",
      bone_kg: "3.30", bmr_kcal: 1790, amr_kcal: 2680,
    }, 180)!;
    expect(c.kg).toBe(80);
    expect(c.grasaKg).toBeCloseTo(16);
    expect(c.magraKg).toBeCloseTo(64);
    expect(c.imc).toBeCloseTo(24.69, 2);
    expect([c.aguaPct, c.musculoPct, c.huesoKg, c.bmr, c.amr]).toEqual([56.4, 40.1, 3.3, 1790, 2680]);
  });

  it("una medida solo con el peso deja el resto vacío", () => {
    const c = composicion({ measured_on: "2026-12-14", weight_kg: 79, body_fat_pct: null })!;
    expect(c).toMatchObject({ kg: 79, grasaPct: null, grasaKg: null, magraKg: null, aguaPct: null, imc: null, bmr: null });
  });

  it("descarta pesos y valores imposibles", () => {
    expect(composicion({ measured_on: "2026-12-14", weight_kg: "0" })).toBeNull();
    expect(composicion({ measured_on: "2026-12-14", weight_kg: "abc" })).toBeNull();
    const c = composicion({ measured_on: "2026-12-14", weight_kg: 79, body_fat_pct: "100", bone_kg: "", muscle_pct: -3 })!;
    expect([c.grasaPct, c.grasaKg, c.huesoKg, c.musculoPct]).toEqual([null, null, null, null]);
  });

  it("el IMC necesita una altura", () => {
    expect(imc(72, 170)).toBeCloseTo(24.91, 2);
    expect(imc(72, null)).toBeNull();
    expect(imc(72, 0)).toBeNull();
  });
});

describe("cambio entre medidas", () => {
  const medida = (dia: string, kg: number, grasa?: number) => composicion({ measured_on: dia, weight_kg: kg, body_fat_pct: grasa ?? null })!;

  it("da por estables los cambios menores que su umbral", () => {
    const c = cambioCuerpo(medida("2026-12-14", 80, 20), medida("2026-12-21", 79.8, 19.4));
    expect(c.dias).toBe(7);
    expect(c.kg).toMatchObject({ sentido: "estable" });
    expect(c.kg!.diferencia).toBeCloseTo(-0.2);
    expect(c.grasaPct).toMatchObject({ sentido: "estable" });
  });

  it("marca si sube o baja al llegar al umbral", () => {
    const c = cambioCuerpo(medida("2026-12-01", 80, 20), medida("2026-12-29", 79.7, 18.5));
    expect(c.dias).toBe(28);
    expect(c.kg!.sentido).toBe("baja");
    expect(c.grasaPct!.sentido).toBe("baja");
    // Grasa de 16 a 14,7445 kg: baja; magra de 64 a 64,9555 kg: sube.
    expect(c.grasaKg!.sentido).toBe("baja");
    expect(c.magraKg!.sentido).toBe("sube");
    expect(c.magraKg!.diferencia).toBeCloseTo(0.9555, 3);
  });

  it("sin grasa en una de las dos, solo compara el peso", () => {
    const c = cambioCuerpo(medida("2026-12-14", 80), medida("2026-12-21", 81, 20));
    expect(c.kg).toMatchObject({ sentido: "sube" });
    expect(c.grasaPct).toBeNull();
    expect(c.grasaKg).toBeNull();
    expect(c.magraKg).toBeNull();
  });
});

describe("leer lo escrito en Pesarse", () => {
  it("acepta coma o punto, redondea a los decimales de cada campo y deja vacíos los que faltan", () => {
    expect(leerMedidaCuerpo({ weight_kg: "78,45", body_fat_pct: "18,64", bone_kg: "3.3", bmr_kcal: "1789,6", muscle_pct: " " })).toEqual({
      errores: null,
      medida: { weight_kg: 78.45, body_fat_pct: 18.6, body_water_pct: null, muscle_pct: null, bone_kg: 3.3, bmr_kcal: 1790, amr_kcal: null },
    });
    expect(leerMedidaCuerpo({ weight_kg: "78," }).medida?.weight_kg).toBe(78);
  });

  it("el peso es obligatorio y cada cifra tiene su rango", () => {
    expect(leerMedidaCuerpo({ body_fat_pct: "18" }).errores).toEqual({ weight_kg: "Escribe tu peso." });
    expect(leerMedidaCuerpo({ weight_kg: "78", body_fat_pct: "80", body_water_pct: "abc", amr_kcal: "12000" }).errores).toEqual({
      body_fat_pct: "Entre 2 y 75 %.", body_water_pct: "Entre 20 y 85 %.", amr_kcal: "Entre 600 y 10000 kcal.",
    });
    expect(leerMedidaCuerpo({ weight_kg: "1.2.3" }).errores).toEqual({ weight_kg: "Entre 20 y 400 kg." });
    expect(leerMedidaCuerpo({ weight_kg: "78", bone_kg: "0,4" }).errores).toEqual({ bone_kg: "Entre 0,5 y 10 kg." });
  });
});

describe("pesadas sin conexión", () => {
  it("la del mismo día sustituye a la anterior y el resto se conserva en orden", () => {
    const a = { measured_on: "2026-12-14", weight_kg: 79 };
    const b = { measured_on: "2026-12-21", weight_kg: 78.4 };
    expect(encolarPesada([a, b], { measured_on: "2026-12-14", weight_kg: 79.2 })).toEqual([b, { measured_on: "2026-12-14", weight_kg: 79.2 }]);
    expect(encolarPesada([], a)).toEqual([a]);
  });
});

describe("semanas y tendencia del cuerpo", () => {
  const c = (dia: string, kg: number, grasa: number | null) => composicion({ measured_on: dia, weight_kg: kg, body_fat_pct: grasa })!;

  it("la media de cada semana, con huecos en las semanas sin pesar", () => {
    const s = semanasCuerpo([c("2026-12-07", 80, 20), c("2026-12-08", 79.8, 20), c("2026-12-21", 79.5, 19)], "2026-12-22", 3);
    expect(s.map((x) => [x.lunes, x.medida && Number(x.medida.kg.toFixed(3))])).toEqual([["2026-12-07", 79.9], ["2026-12-14", null], ["2026-12-21", 79.5]]);
    expect(s[0]!.medida!.dia).toBe("2026-12-08");
  });

  it("la media de la semana cuenta la grasa solo con las medidas que la tienen", () => {
    const [s] = semanasCuerpo([c("2026-12-21", 80, 20), c("2026-12-22", 82, null), c("2026-12-23", 81, 20)], "2026-12-23", 1);
    expect(s!.medida!.kg).toBeCloseTo(81);
    expect(s!.medida!.grasaKg).toBeCloseTo(16.1);
    expect(s!.medida!.musculoPct).toBeNull();
  });

  it("compara la media de la semana con la de la anterior con medidas, no con el día de antes", () => {
    const r = cambioSemanal([c("2026-12-07", 80, 20), c("2026-12-09", 81, 20), c("2026-12-21", 80.6, 20), c("2026-12-22", 79.4, 20)])!;
    expect(r.lunesAnterior).toBe("2026-12-07");
    expect(r.cambio.kg).toMatchObject({ sentido: "baja", diferencia: expect.closeTo(-0.5, 6) });
    expect(cambioSemanal([c("2026-12-21", 80, 20), c("2026-12-22", 79, 20)])).toBeNull();
    expect(cambioSemanal([])).toBeNull();
  });

  it("sabe si la medida está completada", () => {
    expect(estaCompletada(c("2026-12-21", 80, 20))).toBe(false);
    expect(estaCompletada(composicion({ measured_on: "2026-12-21", weight_kg: 80, bmr_kcal: 1790 })!)).toBe(true);
  });

  it("grasa y masa magra en seis semanas con la recta, y lo pequeño estable", () => {
    // Baja 1 kg de grasa en 4 semanas (de 16 a 15) y la magra se queda en 64.
    const medidas = [c("2026-11-24", 80, 20), c("2026-12-08", 79.5, 100 * 15.5 / 79.5), c("2026-12-22", 79, 100 * 15 / 79)];
    const t = tendenciaCuerpo(medidas, "2026-12-22")!;
    expect(t.dias).toBe(28);
    expect(t.grasaKg.diferencia).toBeCloseTo(-1);
    expect(t.grasaKg.sentido).toBe("baja");
    expect(t.magraKg.sentido).toBe("estable");
  });

  it("sin tendencia con menos de tres medidas con grasa, fuera de seis semanas o en menos de dos semanas", () => {
    const tres = [c("2026-12-08", 80, 20), c("2026-12-15", 79.5, 20), c("2026-12-22", 79, 20)];
    expect(tendenciaCuerpo([...tres.slice(0, 2), c("2026-12-22", 79, null)], "2026-12-22")).toBeNull();
    expect(tendenciaCuerpo(tres, "2027-01-25")).toBeNull(); // la del 8 ya queda fuera
    expect(tendenciaCuerpo([c("2026-12-20", 80, 20), c("2026-12-21", 80, 20), c("2026-12-22", 80, 20)], "2026-12-22")).toBeNull();
    expect(tendenciaCuerpo(tres, "2026-12-22")).not.toBeNull();
  });
});
