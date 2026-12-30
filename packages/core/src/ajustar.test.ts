import { describe, expect, it } from "vitest";
import { type Borrador, borradorCambiado, detalleAlimento, errorBorrador, type ItemBorrador, itemDeAlimento, itemsPeticion, momentoLocal, nutrientesItem, tipoPorHora, totalesBorrador } from "./ajustar";

const nuevo = (gramos: number | null, clave = "a"): ItemBorrador => ({
  clave, alimento: { id: "pollo", tipo: "catalogue", nombre: "Pechuga de pollo" }, gramos,
  por100: { kcal: 165, proteina: 31, hidratos: 0, grasa: 4 },
});
const guardado = (gramos: number): ItemBorrador => ({
  clave: "e", entrada: "e1", alimento: { id: "arroz", tipo: "catalogue", nombre: "Arroz" }, gramos,
  instantanea: { gramosBase: 200, valores: { kcal: 260, proteina: 5, hidratos: 56, grasa: 1 } },
  por100: { kcal: 999, proteina: 99, hidratos: 99, grasa: 99 },
});
const borrador = (items: ItemBorrador[]): Borrador => ({ comida: null, tipo: "lunch", dia: "2026-12-11", hora: "14:10", items });

describe("nutrientes", () => {
  it("un alimento nuevo usa sus valores por 100 g", () => {
    expect(nutrientesItem(nuevo(150))).toEqual({ kcal: 247.5, proteina: 46.5, hidratos: 0, grasa: 6 });
  });

  it("una entrada guardada escala su instantánea, no el catálogo actual", () => {
    expect(nutrientesItem(guardado(100))).toEqual({ kcal: 130, proteina: 2.5, hidratos: 28, grasa: 0.5 });
  });

  it("sin cantidad no hay nutrientes ni se inventa nada", () => {
    expect(nutrientesItem(nuevo(null))).toBeNull();
    expect(nutrientesItem(nuevo(0))).toBeNull();
  });

  it("los totales suman lo conocido y cuentan lo pendiente", () => {
    const t = totalesBorrador([nuevo(100), guardado(200), nuevo(null, "b")]);
    expect(t.kcal).toBeCloseTo(425);
    expect(t.proteina).toBeCloseTo(36);
    expect(t.pendientes).toBe(1);
  });
});

describe("guardar", () => {
  it("no deja guardar vacío ni con cantidades pendientes", () => {
    expect(errorBorrador(borrador([]))).toBe("Añade al menos un alimento.");
    expect(errorBorrador(borrador([nuevo(null), nuevo(null, "b")]))).toBe("Falta la cantidad de 2 alimentos.");
    expect(errorBorrador(borrador([nuevo(null)]))).toBe("Falta la cantidad de un alimento.");
    expect(errorBorrador(borrador([nuevo(80)]))).toBeNull();
  });

  it("detecta cambios frente a la comida guardada", () => {
    const g = { ...borrador([guardado(200)]), comida: "m1" };
    expect(borradorCambiado(g, g)).toBe(false);
    expect(borradorCambiado({ ...g, items: [guardado(150)] }, g)).toBe(true);
    expect(borradorCambiado({ ...g, tipo: "dinner" }, g)).toBe(true);
    expect(borradorCambiado(borrador([]), null)).toBe(false);
    expect(borradorCambiado(borrador([nuevo(null)]), null)).toBe(true);
  });

  it("manda gramos y la entrada que se edita", () => {
    expect(itemsPeticion([guardado(150.04), nuevo(80)])).toEqual([
      { entry_id: "e1", food_catalog_item_id: "arroz", user_food_id: null, grams: 150, quantity: 150, unit: "g" },
      { entry_id: null, food_catalog_item_id: "pollo", user_food_id: null, grams: 80, quantity: 80, unit: "g" },
    ]);
    const propio: ItemBorrador = { ...nuevo(30), alimento: { id: "u1", tipo: "user_food", nombre: "Bizcocho" } };
    expect(itemsPeticion([propio])[0]).toMatchObject({ food_catalog_item_id: null, user_food_id: "u1" });
    expect(() => itemsPeticion([nuevo(null)])).toThrow();
  });

  it("el momento lleva el desfase de la zona en ese día", () => {
    const off = -new Date(2026, 11, 11, 14, 10).getTimezoneOffset();
    const m = momentoLocal("2026-12-11", "14:10");
    expect(m.startsWith("2026-12-11T14:10:00")).toBe(true);
    expect(new Date(m).getTime()).toBe(new Date(2026, 11, 11, 14, 10).getTime());
    expect(m.endsWith(off === 0 ? "+00:00" : "")).toBe(true);
  });
});

describe("tipo por hora", () => {
  it("propone según la hora", () => {
    expect(tipoPorHora("08:15")).toBe("breakfast");
    expect(tipoPorHora("14:10")).toBe("lunch");
    expect(tipoPorHora("17:30")).toBe("snack");
    expect(tipoPorHora("21:00")).toBe("dinner");
    expect(tipoPorHora("02:00")).toBe("dinner");
  });
});

describe("de la búsqueda al borrador", () => {
  it("lleva el alimento sin cantidad y con sus valores por 100 g", () => {
    const i = itemDeAlimento({
      id: "y1", kind: "catalogue", display_name: "Yogur natural", brand: "Granja", variant_description: " ", image_url: null,
      calories_per_100g: "61.000", protein_per_100g: "3.5", carbohydrates_per_100g: 4.7, fat_per_100g: "3.2",
    }, "k1");
    expect(i).toEqual({
      clave: "k1", alimento: { id: "y1", tipo: "catalogue", nombre: "Yogur natural", detalle: "Granja", imagen: null }, gramos: null,
      por100: { kcal: 61, proteina: 3.5, hidratos: 4.7, grasa: 3.2 },
    });
    expect(nutrientesItem({ ...i, gramos: 125 })!.kcal).toBeCloseTo(76.25);
  });

  it("une marca y variante", () => {
    expect(detalleAlimento({ brand: "Hacendado", variant_description: "Fresa" })).toBe("Hacendado · Fresa");
    expect(detalleAlimento({ brand: null, variant_description: null })).toBeNull();
  });
});
