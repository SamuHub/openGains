import { describe, expect, it } from "vitest";
import { decodificarTrazado } from "./trazado";
import { enVivo, type Grabacion, huecosDe, terminarGrabacion, textoAvisoKm } from "./grabacion";
import type { PuntoGps } from "./tipos";

/** Hacia el norte a `v` m/s, un punto por segundo, desde el segundo `desde` (t en ms desde 0). */
const corre = (segundos: number, v: number, desde = 0, lat0 = 40.4): PuntoGps[] =>
  Array.from({ length: segundos + 1 }, (_, i) => ({ t: (desde + i) * 1000, lat: lat0 + (i * v) / 111_195.08, lon: -3.7 }));
const g = (p: Partial<Grabacion> = {}): Grabacion =>
  ({ id: "g1", perfilId: "p1", deporte: "carrera", inicio: 0, pausas: [], pausadaDesde: null, kmAvisados: 0, ...p });

describe("carrera en vivo", () => {
  it("cuenta distancia, tiempo, ritmos y el último km cerrado", () => {
    const p = corre(400, 3.333); // 1.333 m a 5:00/km
    const v = enVivo(p, g(), 400_000 + 2_500);
    expect(v.distancia).toBeGreaterThan(1300);
    expect(v.distancia).toBeLessThan(1340);
    expect(v.enMovimiento).toBeCloseTo(402.5, 0); // el reloj sigue entre puntos
    expect(v.ritmoActual! / 60).toBeCloseTo(5, 1);
    expect(v.ritmoMedio! / 60).toBeCloseTo(5, 1);
    expect(v.pausaAutomatica).toBe(false);
    expect(v.ultimoKm!.km).toBe(1);
    expect(v.ultimoKm!.ritmo / 60).toBeCloseTo(5, 1);
  });

  it("en pausa manual no avanza ni el reloj ni la distancia, y sin señal el reloj se para", () => {
    const p = corre(120, 3);
    const pausada = enVivo(p, g({ pausadaDesde: 60_000 }), 200_000);
    expect(pausada.enMovimiento).toBeLessThanOrEqual(61);
    expect(pausada.ritmoActual).toBeNull();
    expect(pausada.pausaAutomatica).toBe(false);
    expect(enVivo(p, g(), 200_000).enMovimiento).toBeCloseTo(120, 0);
  });

  it("parado sin pulsar pausa: pausa automática", () => {
    const p = [...corre(60, 3), ...Array.from({ length: 20 }, (_, i) => ({ t: (61 + i) * 1000, lat: 40.4 + 180 / 111_195.08, lon: -3.7 }))];
    const v = enVivo(p, g(), 81_000);
    expect(v.pausaAutomatica).toBe(true);
    expect(v.ritmoActual).toBeNull();
    expect(v.enMovimiento).toBeLessThan(70);
    expect(enVivo([], g(), 5000)).toMatchObject({ distancia: 0, enMovimiento: 0, ritmoActual: null, ritmoMedio: null, pausaAutomatica: false, ultimoKm: null });
  });

  it("los huecos son saltos largos fuera de las pausas", () => {
    const p = [...corre(10, 3), ...corre(10, 3, 40, 40.41), ...corre(10, 3, 100, 40.42)];
    expect(huecosDe(p, [[55_000, 95_000]])).toEqual([[10_000, 40_000]]);
  });

  it("dice el km, su ritmo y el tiempo total", () => {
    expect(textoAvisoKm(3, 308, 935)).toBe("Kilómetro 3. Ritmo, 5 minutos 8 segundos. Tiempo, 15 minutos 35 segundos.");
    expect(textoAvisoKm(1, 300, 300)).toBe("Kilómetro 1. Ritmo, 5 minutos. Tiempo, 5 minutos.");
    expect(textoAvisoKm(12, 361, 3720)).toBe("Kilómetro 12. Ritmo, 6 minutos 1 segundo. Tiempo, 1 hora 2 minutos.");
  });

  it("al terminar guarda la actividad con sus cifras y el trazado en bruto con los huecos", () => {
    const p = [...corre(300, 3.333), ...corre(300, 3.333, 330, 40.4 + 1000 / 111_195.08)];
    const r = terminarGrabacion(g({ inicio: -5000, pausadaDesde: 635_000 }), p, 640_000, 70)!;
    expect(r.actividad).toMatchObject({ id: "g1", perfilId: "p1", deporte: "carrera", inicio: -5000, fin: 640_000, duracion: 645, fuente: "gps", actualizado: 640_000 });
    expect(r.actividad.distancia).toBeGreaterThan(1950);
    expect(r.actividad.distancia).toBeLessThan(2050);
    expect(r.actividad.parciales.map((x) => x.km)).toEqual([1, 2]);
    expect(r.actividad.kcal).toBeCloseTo((r.actividad.distancia / 1000) * 70, 6);
    const { puntos, huecos } = decodificarTrazado(r.trazado.puntos);
    expect(puntos).toHaveLength(p.length);
    expect(huecos).toEqual([[300_000, 330_000]]);
    expect(terminarGrabacion(g(), corre(2, 1), 3000, 70)).toBeNull(); // menos de 10 m
  });
});
