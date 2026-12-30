import { describe, expect, it } from "vitest";
import { nutrientesItem } from "./ajustar";
import { type FormularioPropio, itemsDeReutilizable, nombrePropuesto, por100DeRacion, valoresPropio } from "./reutilizar";

describe("reutilizar", () => {
  it("lleva las cantidades guardadas con la nutrición actual", () => {
    let n = 0;
    const [a, b] = itemsDeReutilizable([
      { food_catalog_item_id: "avena", food_name: "Avena", grams: "60.000", calories_per_100g: "370", protein_per_100g: 13, carbohydrates_per_100g: 60, fat_per_100g: 7 },
      { user_food_id: "u1", food_name: "Bizcocho", grams: 50, calories_per_100g: null, unavailable: true },
    ], () => `k${++n}`);
    expect(a).toMatchObject({ clave: "k1", gramos: 60, alimento: { id: "avena", tipo: "catalogue" } });
    expect(nutrientesItem(a!)!.kcal).toBeCloseTo(222);
    expect(b).toMatchObject({ clave: "k2", gramos: 50, alimento: { id: "u1", tipo: "user_food" } });
    expect(b!.por100).toBeUndefined();
    expect(nutrientesItem(b!)).toBeNull(); // pendiente: no deja guardar
  });

  it("propone un nombre con los primeros alimentos", () => {
    expect(nombrePropuesto(["Avena", "Yogur natural"])).toBe("Avena y yogur natural");
    expect(nombrePropuesto(["Arroz", "Pollo", "Aceite", "Sal"])).toBe("Arroz, pollo y 2 más");
    expect(nombrePropuesto(["Danone Activia"])).toBe("Danone Activia");
    expect(nombrePropuesto([])).toBe("Mi comida");
    expect(nombrePropuesto(["A".repeat(80)]).length).toBe(60);
  });

  it("pasa los valores de una ración a 100 g", () => {
    expect(por100DeRacion({ kcal: 150, proteina: 6, fibra: null }, 125)).toEqual({ kcal: 120, proteina: 4.8, fibra: null });
    expect(() => por100DeRacion({ kcal: 1 }, 0)).toThrow();
  });
});

describe("alimento propio", () => {
  const f: FormularioPropio = { nombre: " Bizcocho de casa ", marca: "", codigo: "", base: "100", racion: "", kcal: "380", proteina: "6,5", hidratos: "52", grasa: "16", fibra: "", azucares: "30" };

  it("da los valores por 100 g", () => {
    expect(valoresPropio(f)).toEqual({ ok: true, valores: {
      display_name: "Bizcocho de casa", brand: null, barcode: null, calories_per_100g: 380, protein_per_100g: 6.5,
      carbohydrates_per_100g: 52, fat_per_100g: 16, fiber_per_100g: null, sugars_per_100g: 30,
    } });
  });

  it("convierte los de una ración", () => {
    const r = valoresPropio({ ...f, base: "racion", racion: "50", kcal: "190", proteina: "3", hidratos: "26", grasa: "8", azucares: "" });
    expect(r.ok && r.valores).toMatchObject({ calories_per_100g: 380, protein_per_100g: 6, carbohydrates_per_100g: 52, fat_per_100g: 16 });
  });

  it("rechaza lo que no puede ser", () => {
    expect(valoresPropio({ ...f, nombre: " " })).toEqual({ ok: false, error: "Escribe el nombre." });
    expect(valoresPropio({ ...f, grasa: "" })).toEqual({ ok: false, error: "Falta la grasa." });
    expect(valoresPropio({ ...f, codigo: "8480000205583" })).toMatchObject({ ok: false });
    expect(valoresPropio({ ...f, codigo: "8480000205582" })).toMatchObject({ ok: true, valores: { barcode: "8480000205582" } });
    expect(valoresPropio({ ...f, base: "racion", racion: "0" })).toEqual({ ok: false, error: "Indica los gramos de la ración." });
    expect(valoresPropio({ ...f, proteina: "60", hidratos: "60" })).toMatchObject({ ok: false });
    expect(valoresPropio({ ...f, kcal: "950" })).toMatchObject({ ok: false });
  });
});
