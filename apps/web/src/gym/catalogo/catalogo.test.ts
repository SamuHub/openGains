import type { Ejercicio } from "@opengains/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cargarCatalogo, conPropios, repetida } from "./catalogo";

const ej = (id: string, nombre: string, x: Partial<Ejercicio> = {}): Ejercicio => ({
  id, origen: "fuerza", nombre, alias: [], tipo: "fuerza", registro: "peso_reps", principal: ["pecho"], secundarios: [], regiones_extra: [],
  articulaciones: [], material: "Barra", dificultad: null, unilateral: false, estilo: null, descripcion: null, pasos: [], consejos: [], media: null,
  atribucion: "", grupo: "g-press", ...x,
});
const JSONS: Record<string, unknown> = {
  "catalogo.json": {
    ejercicios: [ej("f-1", "Press de banca"), ej("f-2", "Press de banca con barra"), ej("f-3", "Press de banca con barra (v. 2)")],
    retirados: [{ id: "r-cat-cow", nombre: "Gato y vaca", registro: "reps" }],
  },
  "taxonomia.json": { musculos: { pecho: { nombre: "Pecho", regiones: [], zona: "torso_sup", patron: null } }, materiales: ["Barra"] },
  "tresd.json": { base: "3d/x", minis: "media/3d-x", ejercicios: { "f-2": { clip: "a", musculos: [], errores: [] }, "f-3": { clip: "a", musculos: [], errores: [], repetido: true } } },
};

describe("catálogo", () => {
  afterEach(() => vi.unstubAllGlobals());
  const cargar = async () => {
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(JSONS[url.split("/").at(-1)!])));
    return cargarCatalogo();
  };

  it("enseña primero los que tienen 3D y no propone como variante las fichas repetidas", async () => {
    const c = await cargar();
    expect(c.buscar("press de banca")[0]).toBe("f-2");
    expect(c.buscar("press de banca")).toHaveLength(3);
    expect(c.variantes(c.porId.get("f-1")!).map((e) => e.id)).toEqual(["f-2"]);
    expect(["f-1", "f-2", "f-3"].filter((id) => repetida(id, c.tresd))).toEqual(["f-3"]);
  });
  it("buscar por el nombre de una ficha repetida lleva a la que se queda", async () => {
    expect((await cargar()).buscar("(v. 2)")).toEqual(["f-2", "f-3"]);
  });
  it("los propios van delante de todos", async () => {
    const c = conPropios(await cargar(), [ej("u-1", "Press de banca del garaje", { origen: "usuario" })]);
    expect(c.buscar("press de banca").slice(0, 2)).toEqual(["u-1", "f-2"]);
  });
  it("los de movilidad retirados conservan el nombre, pero no se encuentran", async () => {
    const c = await cargar();
    expect(c.porId.get("r-cat-cow")?.nombre).toBe("Gato y vaca");
    expect(c.lista.some((e) => e.id === "r-cat-cow")).toBe(false);
    expect(c.buscar("gato y vaca")).toEqual([]);
  });
});
