import { describe, expect, it } from "vitest";
import { cortesDeRuta, decodificarTrazado, tramosDeRuta, perfilDeRuta, prepararImportacion, rachaCardio, recordsCardio, resumirActividad, semanaCardio } from "./index";
import type { Intervalo } from "./tipos";

const inicio = new Date(2026, 11, 6, 12).getTime(); // domingo
const puntos = Array.from({ length: 121 }, (_, i) => ({
  t: inicio + i * 1000 + (i >= 61 ? 30_000 : 0),
  lat: 40.4 + (i * 4 + (i >= 61 ? 90 : 0)) / 111_195,
  lon: -3.7, ele: i / 2, precision: i === 9 ? 60 : 4.2,
}));
const huecos: Intervalo[] = [[puntos[60]!.t, puntos[61]!.t]];

describe("perfil e historial de cardio", () => {
  it("comparte las muestras entre el mapa y las gráficas, conservando el hueco y la precisión del GPS", () => {
    const { actividad, trazado } = prepararImportacion({ puntos, huecos, deporte: "carrera", nombre: "Vuelta" }, "a", "p", "carrera", 70, inicio);
    expect(actividad).toMatchObject({ nota: "Vuelta", fuente: "archivo", duracion: 150, enMovimiento: 119 });
    expect(actividad.distancia).toBeCloseTo(476, 0);
    const guardado = decodificarTrazado(trazado.puntos);
    expect(guardado.huecos).toEqual(huecos);
    expect(guardado.puntos[9]!.precision).toBe(60);
    const r = resumirActividad(guardado.puntos, { pausas: guardado.huecos })!;
    expect([...cortesDeRuta(r.puntos, guardado.huecos)]).toEqual([60]);
    // Mapa de calor: dos tramos (antes y después de la pausa), con menos puntos que el trazado.
    const tramos = tramosDeRuta(guardado.puntos, guardado.huecos);
    expect(tramos).toHaveLength(2);
    expect(tramos.flat().length).toBeLessThan(guardado.puntos.length);
    const perfil = perfilDeRuta(r);
    expect(perfil[0]).toMatchObject({ metros: 0, altitud: 0, punto: { lat: puntos[0]!.lat, lon: -3.7 } });
    expect(perfil.at(-1)).toMatchObject({ metros: r.distancia, altitud: 60 });
    expect(perfil[2]!.ritmo).toBeCloseTo(250, -1);
  });

  it("separa récords por deporte, conserva los históricos y cuenta semanas y rachas de calendario", () => {
    const { actividad: domingo } = prepararImportacion({ puntos, huecos, deporte: null, nombre: null }, "d", "p", "carrera", null, inicio);
    const lunes = { ...domingo, id: "l", inicio: inicio + 86_400_000, mejoresMarcas: [{ distancia: 400, segundos: 90, desde: 0 }] };
    const martes = { ...lunes, id: "m", inicio: inicio + 172_800_000 };
    const aPie = { ...martes, id: "p", deporte: "caminata" as const };
    const todos = [martes, domingo, aPie, lunes];
    const records = recordsCardio(todos);
    expect([...records.porActividad.keys()]).toEqual(["d", "l", "p"]);
    expect(records.actuales.map((m) => m.actividadId)).toEqual(["l", "p"]);
    expect(semanaCardio(todos, "2026-12-07").distancia).toBe(lunes.distancia);
    const dias = new Set(["2026-12-06", "2026-12-07", "2026-12-08"]);
    expect(rachaCardio(dias, "2026-12-09")).toBe(3);
    expect(rachaCardio(dias, "2026-12-10")).toBe(0);
  });
});
