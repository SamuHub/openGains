import { describe, expect, it } from "vitest";
import { dentroDelMapa, encuadre, encuadreHabitual, proyectarRuta, proyectarRutas, simplificarRuta } from "./proyeccion";

describe("proyección de la ruta", () => {
  it("encuadra y sabe si la ruta cabe en el mapa", () => {
    const retiro = [{ lat: 40.415, lon: -3.684 }, { lat: 40.42, lon: -3.68 }];
    const madrid = [-4.58, 39.88, -3.05, 41.17] as const;
    expect(encuadre(retiro)).toEqual([-3.684, 40.415, -3.68, 40.42]);
    expect(encuadre([])).toBeNull();
    expect(dentroDelMapa(retiro, madrid)).toBe(true);
    expect(dentroDelMapa([...retiro, { lat: 41.39, lon: 2.17 }], madrid)).toBe(false); // Barcelona
  });

  it("dibuja centrada y sin deformar: un cuadrado en el terreno es un cuadrado", () => {
    const lado = 0.01, k = Math.cos((40.405 * Math.PI) / 180);
    const cuadrado = [{ lat: 40.4, lon: -3.7 }, { lat: 40.4, lon: -3.7 + lado / k }, { lat: 40.41, lon: -3.7 + lado / k }, { lat: 40.41, lon: -3.7 }];
    const r = proyectarRuta(cuadrado, 200, 100, 10)!;
    expect(r.inicio.x).toBeCloseTo(60, 6);
    expect(r.inicio.y).toBeCloseTo(90, 6);
    expect(r.fin.x).toBeCloseTo(60, 6);
    expect(r.fin.y).toBeCloseTo(10, 6);
    expect(r.d.startsWith("M60.0 90.0L140.0 90.0L140.0 10.0L60.0 10.0")).toBe(true);
    expect(proyectarRuta(cuadrado.slice(0, 1), 200, 100)).toBeNull();
  });
});

describe("rutas para el mapa de calor", () => {
  // Una recta norte-sur de 1 km con un punto cada 10 m y una desviación de 3 m en medio, y un pico de 50 m.
  const recta = Array.from({ length: 101 }, (_, i) => ({ lat: 40.4 + (i * 10) / 111_320, lon: -3.7 + (i === 50 ? 3 / (111_320 * Math.cos((40.4 * Math.PI) / 180)) : 0) }));
  it("simplifica quitando lo que se aparta menos que la tolerancia", () => {
    expect(simplificarRuta(recta, 8)).toEqual([recta[0], recta[100]]);
    const pico = recta.map((p, i) => (i === 30 ? { ...p, lon: p.lon + 50 / (111_320 * Math.cos((40.4 * Math.PI) / 180)) } : p));
    expect(simplificarRuta(pico, 8)).toEqual([pico[0], pico[29], pico[30], pico[31], pico[100]]);
    expect(simplificarRuta(recta.slice(0, 2))).toHaveLength(2);
  });

  it("encuadra las salidas habituales, sin la salida lejana", () => {
    const casa = (d: number) => [[{ lat: 40.40 + d, lon: -3.70 }, { lat: 40.41 + d, lon: -3.69 }]];
    const viaje = [[{ lat: 43.36, lon: -8.41 }, { lat: 43.37, lon: -8.40 }]]; // A Coruña
    expect(encuadreHabitual([casa(0), casa(0.005), viaje])).toEqual([-3.70, 40.40, -3.69, 40.415]);
    expect(encuadreHabitual([casa(0), viaje], 15)).toEqual([-3.70, 40.40, -3.69, 40.41]); // con dos a la par, gana la primera
    expect(encuadreHabitual([casa(0), casa(0.005), viaje], 2000)![0]).toBe(-8.41);
    expect(encuadreHabitual([])).toBeNull();
  });

  it("proyecta varias rutas en el mismo dibujo", () => {
    const [a, b] = proyectarRutas([[{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }], [{ lat: 0.5, lon: 0.5 }]], 100, 100, [0, 0, 1, 1], 0);
    expect(a).toBe("M0.0 100.0L100.0 0.0");
    expect(b).toBe("M50.0 50.0");
  });
});
