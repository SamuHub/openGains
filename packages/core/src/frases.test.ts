import { describe, expect, it } from "vitest";
import { FRASES, fraseDelResumen, numeroPeriodo } from "./frases";

function lunes(i: number): string {
  return new Date(Date.UTC(2026, 0, 5) + i * 7 * 86_400_000).toISOString().slice(0, 10);
}

describe("frases", () => {
  it("hay muchas, sin repetir y bien escritas", () => {
    expect(FRASES.length).toBeGreaterThanOrEqual(150);
    expect(new Set(FRASES.map((f) => f.texto)).size).toBe(FRASES.length);
    for (const f of FRASES) {
      expect(f.texto).toMatch(/^[«¿¡A-ZÁÉÍÓÚÑ]/);
      expect(f.texto).toMatch(/[.!?]$/);
      expect(f.texto).not.toMatch(/[«»"]/);
      if (f.autor !== null) expect(f.autor.trim()).toBe(f.autor);
    }
  });
  it("numera los periodos", () => {
    expect(numeroPeriodo("semana", "1970-01-05")).toBe(0);
    expect(numeroPeriodo("semana", "1970-01-12")).toBe(1);
    expect(numeroPeriodo("mes", "2026-12-01")).toBe(2026 * 12 + 11);
    expect(numeroPeriodo("año", "2026-01-01")).toBe(2026);
  });
  it("la misma frase cada vez que se abre un resumen", () => {
    expect(fraseDelResumen("semana", "2026-12-07")).toBe(fraseDelResumen("semana", "2026-12-07"));
  });
  it("no repite frase hasta haberlas usado todas", () => {
    const semanas = Array.from({ length: FRASES.length }, (_, i) => fraseDelResumen("semana", lunes(i)).texto);
    expect(new Set(semanas).size).toBe(FRASES.length);
    const meses = Array.from({ length: 24 }, (_, i) => fraseDelResumen("mes", `${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`).texto);
    expect(new Set(meses).size).toBe(24);
  });
});
