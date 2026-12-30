import { describe, expect, it } from "vitest";
import { completarSerie, objetivoSustituido, repartirSeries, type ValoresSerie } from "./entreno";

const v = (x: Partial<ValoresSerie> = {}): ValoresSerie => ({ kg: null, reps: null, segundos: null, metros: null, respiraciones: null, ...x });

describe("completarSerie", () => {
  it("rellena lo vacío con lo sugerido y respeta lo escrito", () => {
    expect(completarSerie(v({ kg: 65 }), { kg: 60, reps: 8 }, "peso_reps")).toEqual({ valores: v({ kg: 65, reps: 8 }), falta: null });
  });
  it("dice el primer dato que falta", () => {
    expect(completarSerie(v(), null, "peso_reps").falta).toBe("kg");
    expect(completarSerie(v({ kg: 60 }), null, "peso_reps").falta).toBe("reps");
    expect(completarSerie(v({ metros: 500 }), null, "distancia_tiempo").falta).toBe("segundos");
  });
  it("un cero escrito no vale como dato necesario", () => {
    expect(completarSerie(v({ kg: 0, reps: 8 }), { kg: 60 }, "peso_reps").falta).toBe("kg");
  });
  it("con lastre o asistencia los kilos son opcionales", () => {
    expect(completarSerie(v({ reps: 5 }), null, "lastre").falta).toBeNull();
    expect(completarSerie(v({ reps: 5 }), null, "asistencia").falta).toBeNull();
  });
  it("lo que se medía por respiraciones pide respiraciones", () => {
    expect(completarSerie(v({ segundos: 30 }), null, "tiempo", "respiraciones").falta).toBe("respiraciones");
    expect(completarSerie(v({ segundos: 30 }), null, "tiempo").falta).toBeNull();
  });
});

describe("sustituir", () => {
  const o = { series: 4, repsMin: 6, repsMax: 8, kg: 80, segundos: null };
  it("del objetivo quedan las series y las repeticiones, sin los kilos", () => {
    expect(objetivoSustituido(o, "peso_reps", "peso_reps")).toEqual({ ...o, kg: null });
    expect(objetivoSustituido(o, "peso_reps", "tiempo")).toBeNull();
    expect(objetivoSustituido(null, "peso_reps", "peso_reps")).toBeNull();
  });
  it("una serie por lados a medias se queda entera con las hechas", () => {
    const s = (id: string, lado: "izq" | "der" | null, hecha: 0 | 1) => ({ id, lado, hecha });
    const r = repartirSeries([s("a", "izq", 1), s("b", "der", 0), s("c", "izq", 0), s("d", "der", 0)]);
    expect([r.hechas.map((x) => x.id), r.faltan.map((x) => x.id)]).toEqual([["a", "b"], ["c", "d"]]);
    expect(repartirSeries([s("a", null, 0), s("b", null, 1)]).faltan.map((x) => x.id)).toEqual(["a"]);
  });
});
