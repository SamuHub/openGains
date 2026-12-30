import { describe, expect, it } from "vitest";
import { cuadriculaAnual, mediaPasos, objetivoPasos, rachasPasos } from "./movimientoDia";
import { pasosPorHora } from "./pasos";
import { sumarDias } from "./comida";
import type { MuestraLeida } from "./salud";

const HOY = "2026-12-12"; // sábado
const d = (atras: number, pasos: number) => ({ dia: sumarDias(HOY, -atras), pasos });

describe("movimiento", () => {
  it("el objetivo es la mediana de los últimos 30 días sin hoy, redondeada a 500", () => {
    expect(objetivoPasos([d(0, 30000), d(1, 7200), d(2, 8100), d(3, 9900)], HOY)).toBe(8000);
    expect(objetivoPasos([d(1, 7000), d(2, 8000), d(3, 9000), d(4, 10000)], HOY)).toBe(8500); // par: media de los dos del medio
    expect(objetivoPasos([d(1, 7000), d(2, 8000), d(40, 9000)], HOY)).toBeNull(); // el de hace 40 días no cuenta
    expect(objetivoPasos([d(1, 100), d(2, 200), d(3, 300)], HOY)).toBe(1000);
  });

  it("cuenta la racha hasta hoy (hoy aún puede llegar) y la mejor", () => {
    const dias = [d(0, 2000), d(1, 9000), d(2, 9500), d(4, 9000), d(5, 9000), d(6, 9000), d(7, 9000)];
    expect(rachasPasos(dias, 8000, HOY)).toEqual({ actual: 2, mejor: 4 });
    expect(rachasPasos([...dias, d(0, 8000)], 8000, HOY).actual).toBe(3);
    expect(rachasPasos([], 8000, HOY)).toEqual({ actual: 0, mejor: 0 });
  });

  it("dibuja el año por semanas de lunes a domingo, con niveles y el objetivo en el 4", () => {
    const c = cuadriculaAnual([d(0, 9000), d(1, 1000), d(2, 4000), d(3, 7000)], 8000, HOY, 2);
    expect(c).toHaveLength(2);
    expect(c[1]!.map((x) => x.dia)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(c[1]!.map((x) => x.nivel)).toEqual([0, 0, 3, 2, 1, 4, 0]);
    expect(c[1]![6]).toMatchObject({ futuro: true, pasos: null });
    expect(c[0]![0]!.dia).toBe("2026-11-30");
    // Sin objetivo, por tercios del máximo y sin el 4.
    expect(cuadriculaAnual([d(0, 9000), d(1, 1000)], null, HOY, 1)[0]!.map((x) => x.nivel)).toEqual([0, 0, 0, 0, 1, 3, 0]);
  });

  it("media de los días con datos de un periodo", () => {
    expect(mediaPasos([d(0, 1000), d(1, 3000), d(9, 9000)], sumarDias(HOY, -6), HOY)).toBe(2000);
    expect(mediaPasos([], HOY, HOY)).toBeNull();
  });

  it("reparte los pasos de hoy por horas locales", () => {
    const t = (h: string) => new Date(`${HOY}T${h}:00`).getTime();
    const m = (valor: number, desde: string, hasta: string, fuente = "iphone"): MuestraLeida => ({ tipo: "pasos", valor, inicio: t(desde), fin: t(hasta), fuente, diario: false });
    const h = pasosPorHora([m(600, "09:30", "10:30"), m(100, "18:00", "18:10"), m(900, "18:00", "18:10", "reloj")], HOY);
    expect(h).toHaveLength(24);
    expect([h[9], h[10], h[18], h[0]]).toEqual([300, 300, 900, 0]);
  });
});
