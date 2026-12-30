import { describe, expect, it } from "vitest";
import { cambiarPorKilo, cambiarReparto, descuadre, errorMedida, fechaLocal, INTENSIDAD_INICIAL, INTENSIDADES, pasosPlan, porKiloDeReparto, redondear, type Reparto, textoEntrada, validarReparto } from "./plan";

const reparto = (c: string, p: string, h: string, g: string, f = "30"): Reparto => ({ calorias: c, proteina: p, hidratos: h, grasa: g, fibra: f });

describe("pasosPlan", () => {
  it("la vía calculada recorre el cuestionario y omite la intensidad al mantener", () => {
    expect(pasosPlan("calculate", "lose")).toEqual(["objective", "adjustment", "age", "equation", "height", "weight", "activity", "training", "summary"]);
    expect(pasosPlan("calculate", "maintain")).toEqual(["objective", "age", "equation", "height", "weight", "activity", "training", "summary"]);
    expect(pasosPlan("calculate", null)).toContain("adjustment");
  });
  it("la vía manual va directa al reparto", () => {
    expect(pasosPlan("manual")).toEqual(["summary"]);
  });
  it("las intensidades son las que admite el servidor e incluyen la inicial", () => {
    expect(INTENSIDADES.lose).toEqual([-0.1, -0.15, -0.2]);
    expect(INTENSIDADES.gain).toEqual([0.05, 0.1]);
    for (const o of ["lose", "maintain", "gain"] as const) expect(INTENSIDADES[o]).toContain(INTENSIDAD_INICIAL[o]);
  });
});

describe("redondear y textoEntrada", () => {
  it("redondea las mitades hacia arriba sin el error de coma flotante", () => {
    expect(redondear(1.005, 2)).toBe(1.01);
    expect(redondear(2.25, 1)).toBe(2.3);
    expect(redondear(2149.5, 0)).toBe(2150);
    expect(redondear(-2.25, 1)).toBe(-2.2);
  });
  it("escribe con coma y sin separador de miles", () => {
    expect(textoEntrada("2150.000", 0)).toBe("2150");
    expect(textoEntrada("72.500")).toBe("72,5");
    expect(textoEntrada(null)).toBe("");
    expect(textoEntrada("no")).toBe("");
  });
});

describe("cambiarReparto", () => {
  // 2.000 kcal, 150 g de proteína y 60 g de grasa dejan (2000 − 600 − 540) / 4 = 215 g de hidratos.
  const base = reparto("2000", "150", "215", "60");

  it("en un plan calculado, calorías, proteína o grasa recalculan los hidratos", () => {
    expect(cambiarReparto(base, "calorias", "2100", true).hidratos).toBe("240");
    expect(cambiarReparto(base, "proteina", "160,5", true).hidratos).toBe("204,5");
    expect(cambiarReparto(base, "grasa", "70", true).hidratos).toBe("192,5");
  });
  it("los hidratos recalculan las calorías (enteras)", () => {
    const r = cambiarReparto(base, "hidratos", "200,3", true);
    expect(r.calorias).toBe("1941");
    expect(r.hidratos).toBe("200,3");
  });
  it("si proteína y grasa superan las calorías, los hidratos quedan negativos y no se puede guardar", () => {
    const r = cambiarReparto(base, "calorias", "1000", true);
    expect(r.hidratos).toBe("-35");
    expect(validarReparto(r, true)).toEqual({ ok: false, error: "Las proteínas y grasas superan tus calorías. Revisa el reparto." });
  });
  it("mientras falta un número, o en la vía manual, no toca los demás campos", () => {
    expect(cambiarReparto(base, "calorias", "", true)).toEqual({ ...base, calorias: "" });
    expect(cambiarReparto(base, "calorias", "2500", false)).toEqual({ ...base, calorias: "2500" });
    expect(cambiarReparto(base, "fibra", "25", true)).toEqual({ ...base, fibra: "25" });
  });
});

describe("validarReparto", () => {
  it("devuelve los números para el servidor; la fibra vacía es null", () => {
    expect(validarReparto(reparto("2000", "150", "215", "60", ""), true)).toEqual({
      ok: true, objetivos: { calories: 2000, protein: 150, carbohydrates: 215, fat: 60, fiber: null },
    });
  });
  it("rechaza vacíos, calorías no positivas y macros negativos", () => {
    expect(validarReparto(reparto("", "1", "1", "1"), false)).toMatchObject({ ok: false });
    expect(validarReparto(reparto("0", "1", "1", "1"), false)).toEqual({ ok: false, error: "Las calorías tienen que ser mayores que cero." });
    expect(validarReparto(reparto("2000", "-1", "1", "1"), false)).toEqual({ ok: false, error: "Los macros no pueden ser negativos." });
    expect(validarReparto(reparto("2000", "1", "1", "1", "x"), false)).toEqual({ ok: false, error: "La fibra no es un número." });
  });
  it("la vía manual admite calorías y macros que no cuadran", () => {
    expect(validarReparto(reparto("1000", "150", "100", "60"), false).ok).toBe(true);
  });
});

describe("descuadre", () => {
  it("avisa a partir de 5 kcal de diferencia", () => {
    expect(descuadre({ calories: 2000, protein: 150, carbohydrates: 215, fat: 60, fiber: 30 })).toBeNull();
    expect(descuadre({ calories: 2005, protein: 150, carbohydrates: 215, fat: 60, fiber: 30 })).toBeNull();
    expect(descuadre({ calories: 2100, protein: 150, carbohydrates: 215, fat: 60, fiber: null })).toBe(100);
  });
});

describe("errorMedida", () => {
  it("la edad es entera, de 18 a 120", () => {
    expect(errorMedida("age", "17")).toBe("El plan es para mayores de 18 años.");
    expect(errorMedida("age", "30,5")).toBe("La edad es un número entero.");
    expect(errorMedida("age", "121")).toBe("Revisa la edad.");
    expect(errorMedida("age", "35")).toBeNull();
  });
  it("altura y peso son positivos con máximos técnicos", () => {
    expect(errorMedida("height_cm", "0")).toBe("Tiene que ser mayor que cero.");
    expect(errorMedida("height_cm", "301")).toBe("Revisa la altura.");
    expect(errorMedida("weight_kg", "72,5")).toBeNull();
    expect(errorMedida("weight_kg", "")).toBe("Escribe un número.");
    expect(errorMedida("target_weight_kg", "")).toBeNull();
    expect(errorMedida("target_weight_kg", "601")).toBe("Revisa el peso.");
  });
});

describe("fechaLocal", () => {
  it("usa la fecha del móvil, no la UTC", () => {
    const d = new Date(2026, 11, 11, 0, 30);
    expect(fechaLocal(d)).toBe("2026-12-11");
  });
});

describe("proteína por kilo", () => {
  it("se lee con el peso real y sin peso queda vacía", () => {
    expect(porKiloDeReparto(reparto("2100", "128", "250", "64"), 80)).toBe("1,6");
    expect(porKiloDeReparto(reparto("2100", "130", "250", "64"), 79)).toBe("1,65");
    expect(porKiloDeReparto(reparto("2100", "130", "250", "64"), null)).toBe("");
    expect(porKiloDeReparto(reparto("2100", "", "250", "64"), 80)).toBe("");
  });

  it("escrita en g/kg pasa a gramos y mantiene la cuadratura del plan calculado", () => {
    expect(cambiarPorKilo(reparto("2100", "128", "250", "64"), "2", 79.5, false).proteina).toBe("159");
    const calculado = cambiarPorKilo(reparto("2100", "128", "253", "64"), "2,0", 80, true);
    expect(calculado).toMatchObject({ proteina: "160", hidratos: "221" });
    const r = reparto("2100", "128", "250", "64");
    expect(cambiarPorKilo(r, "1,", 80, false).proteina).toBe("80");
    expect(cambiarPorKilo(r, "x", 80, false)).toBe(r);
    expect(cambiarPorKilo(r, "", 80, false)).toBe(r);
  });
});
