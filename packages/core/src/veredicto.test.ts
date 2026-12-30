import { describe, expect, it } from "vitest";
import { veredicto } from "./veredicto";

const base = { pesoKg: 80, fuerza: 0, entrenosSemana: 3, objetivoDias: 3 };

describe("veredicto", () => {
  it("perder peso a buen ritmo, con la fuerza y la constancia: bien", () => {
    const v = veredicto({ ...base, objetivo: "lose", kgSemana: -0.4 });
    expect(v.estado).toBe("bien");
    expect(v.titulo).toBe("Vas bien");
    expect(v.puntos.map((p) => p.texto)).toEqual([
      "Bajas 0,4 kg por semana, a buen ritmo.", "Mantienes la fuerza.", "Entrenas 3 días por semana, como te propones.",
    ]);
  });
  it("perder peso demasiado rápido o sin bajar: atento", () => {
    expect(veredicto({ ...base, objetivo: "lose", kgSemana: -1 }).estado).toBe("atento");
    expect(veredicto({ ...base, objetivo: "lose", kgSemana: -0.05 }).puntos[0]!.texto).toBe("Tu peso apenas baja (0,1 kg por semana).");
  });
  it("el peso al revés del objetivo: revisar", () => {
    expect(veredicto({ ...base, objetivo: "lose", kgSemana: 0.3 }).estado).toBe("revisar");
    expect(veredicto({ ...base, objetivo: "gain", kgSemana: -0.3 }).estado).toBe("revisar");
  });
  it("ganar: entre 0,1 y 0,5 % por semana", () => {
    expect(veredicto({ ...base, objetivo: "gain", kgSemana: 0.2 }).estado).toBe("bien");
    expect(veredicto({ ...base, objetivo: "gain", kgSemana: 0.6 }).estado).toBe("atento");
  });
  it("mantener: ±0,25 % y revisar solo si se va mucho", () => {
    expect(veredicto({ ...base, objetivo: "maintain", kgSemana: 0.1 }).puntos[0]!.texto).toBe("Tu peso se mantiene estable.");
    expect(veredicto({ ...base, objetivo: "maintain", kgSemana: 0.4 }).estado).toBe("atento");
    expect(veredicto({ ...base, objetivo: "maintain", kgSemana: -0.7 }).estado).toBe("revisar");
  });
  it("fuerza y constancia", () => {
    const v = veredicto({ ...base, objetivo: "lose", kgSemana: -0.4, fuerza: -0.08, entrenosSemana: 1.5 });
    expect(v.estado).toBe("atento");
    expect(v.puntos.map((p) => p.texto)).toEqual([
      "Bajas 0,4 kg por semana, a buen ritmo.", "Tu fuerza baja un 8 %: cuida la proteína y el descanso.",
      "Entrenas 1,5 días por semana de los 3 que te propones.",
    ]);
    expect(veredicto({ ...base, objetivo: "gain", kgSemana: 0.2, fuerza: 0.06 }).puntos[1]!.texto).toBe("Tu fuerza sube un 6 %.");
  });
  it("sin pesadas ni fuerza solo juzga la constancia", () => {
    const v = veredicto({ ...base, objetivo: "lose", kgSemana: null, pesoKg: null, fuerza: null, entrenosSemana: 1 });
    expect(v.puntos).toEqual([{ tipo: "aviso", texto: "Entrenas 1 día por semana de los 3 que te propones." }]);
  });
});

describe("veredicto con la báscula", () => {
  const v = (diferencia: number, umbral = 0.8) => ({ diferencia, sentido: (Math.abs(diferencia) < umbral ? "estable" : diferencia > 0 ? "sube" : "baja") as "sube" | "baja" | "estable" });
  const cuerpo = (g: number, m: number) => ({ grasaKg: v(g), magraKg: v(m), dias: 28, medidas: 4 });
  const textos = (objetivo: "lose" | "gain" | "maintain", g: number, m: number) =>
    veredicto({ ...base, objetivo, kgSemana: null, cuerpo: cuerpo(g, m) }).puntos.map((p) => `${p.tipo}: ${p.texto}`).slice(0, -2);

  it("perder: baja la grasa y se conserva la magra", () => {
    expect(textos("lose", -1.2, -0.3)).toEqual(["ok: Pierdes 1,2 kg de grasa en 4 semanas.", "ok: Conservas tu masa magra."]);
    expect(textos("lose", -0.2, -1.5)).toEqual(["aviso: Tu grasa no baja en 4 semanas.", "aviso: Pierdes 1,5 kg de masa magra en 4 semanas: cuida la proteína y la fuerza."]);
  });
  it("ganar: sube la magra más que la grasa", () => {
    expect(textos("gain", 0.5, 1)).toEqual(["ok: Ganas 1 kg de masa magra en 4 semanas."]);
    expect(textos("gain", 1.5, 0.9)).toEqual(["ok: Ganas 0,9 kg de masa magra en 4 semanas.", "aviso: Ganas más grasa (1,5 kg) que masa magra."]);
  });
  it("mantener: que nada se vaya", () => {
    expect(textos("maintain", 0, 0)).toEqual(["ok: Tu grasa y tu masa magra se mantienen."]);
    expect(textos("maintain", -1, 0.9)).toEqual(["ok: Pierdes 1 kg de grasa sin perder masa magra."]);
    expect(textos("maintain", 1, -1)).toEqual(["aviso: Tu grasa sube 1 kg en 4 semanas.", "aviso: Pierdes 1 kg de masa magra en 4 semanas."]);
  });
});
